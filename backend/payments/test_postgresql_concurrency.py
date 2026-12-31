import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import close_old_connections, connection
from django.db.models import Sum
from django.test import TransactionTestCase

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest

from .models import (
    CollaborationAgreement,
    CreatorEarning,
    FinancialAuditEvent,
    PaymentTransaction,
    Payout,
    PayoutEarningAllocation,
)
from .services import (
    mark_payout_paid,
    mark_payout_unpaid,
    reserve_payout,
)


@skipUnless(connection.vendor == "postgresql", "PostgreSQL row locking is required.")
class PayoutPostgreSQLConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.creator = User.objects.create_user(
            username="pg-payout-creator",
            email="pg-payout-creator@test.local",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.creator,
            role=UserProfile.Role.CREATOR,
            creator_display_name="PG Creator",
        )
        self.advertiser = User.objects.create_user(
            username="pg-payout-advertiser",
            email="pg-payout-advertiser@test.local",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.advertiser,
            role=UserProfile.Role.ADVERTISER,
            organization_name="PG Organization",
        )
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="PG payout campaign",
            description="Concurrency test",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
            platforms=["YouTube"],
            budget=Decimal("1000.00"),
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
        )
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=campaign,
            proposed_deliverables="Video",
            budget=Decimal("100.00"),
            status=CollaborationRequest.Status.COMPLETED,
        )
        agreement = CollaborationAgreement.objects.create(
            collaboration=collaboration,
            organization=self.advertiser,
            creator=self.creator,
            agreed_compensation=Decimal("100.00"),
            currency="USD",
            agreement_source="COLLABORATION",
        )
        payment = PaymentTransaction.objects.create(
            agreement=agreement,
            payer=self.advertiser,
            payee=self.creator,
            gross_amount=Decimal("100.00"),
            currency="USD",
            platform_fee=Decimal("0.00"),
            net_creator_amount=Decimal("100.00"),
            payment_provider="fake",
            provider_transaction_reference="pg-payout-payment",
            idempotency_key="pg-payout-payment",
            status=PaymentTransaction.Status.SUCCEEDED,
        )
        self.earning = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=collaboration,
            payment_transaction=payment,
            gross_amount=Decimal("100.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("100.00"),
            paid_amount=Decimal("0.00"),
            currency="USD",
            status=CreatorEarning.Status.AVAILABLE,
        )

    def test_two_concurrent_reservations_cannot_overdraw_balance(self):
        barrier = threading.Barrier(2)

        def reserve(amount, key):
            close_old_connections()
            barrier.wait(timeout=10)
            creator = User.objects.get(pk=self.creator.pk)
            try:
                payout = reserve_payout(
                    creator=creator,
                    amount=Decimal(amount),
                    currency="USD",
                    idempotency_key=key,
                )
                return ("success", payout.pk)
            except ValueError as exc:
                return ("rejected", str(exc))
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [
                executor.submit(reserve, "60.00", "pg-reserve-60-a"),
                executor.submit(reserve, "60.00", "pg-reserve-60-b"),
            ]
            results = [future.result(timeout=30) for future in futures]

        self.assertEqual([result[0] for result in results].count("success"), 1)
        self.assertEqual([result[0] for result in results].count("rejected"), 1)
        reserved_total = Payout.objects.filter(
            creator=self.creator,
            status__in={
                Payout.Status.REQUESTED,
                Payout.Status.PENDING,
                Payout.Status.PROCESSING,
            },
        ).aggregate(total=Sum("amount"))["total"]
        self.assertEqual(reserved_total, Decimal("60.00"))

    def test_concurrent_completion_and_failure_are_conflicting_transition_safe(self):
        payout = Payout.objects.create(
            creator=self.creator,
            amount=Decimal("100.00"),
            currency="USD",
            idempotency_key="pg-completion-race",
        )
        barrier = threading.Barrier(2)

        def complete():
            close_old_connections()
            barrier.wait(timeout=10)
            try:
                mark_payout_paid(payout=Payout.objects.get(pk=payout.pk))
                return "paid"
            except ValueError:
                return "rejected"
            finally:
                close_old_connections()

        def fail():
            close_old_connections()
            barrier.wait(timeout=10)
            try:
                mark_payout_unpaid(
                    payout=Payout.objects.get(pk=payout.pk),
                    next_status=Payout.Status.FAILED,
                    reason="Concurrent provider failure",
                )
                return "failed"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [executor.submit(complete), executor.submit(fail)]
            futures_result = [future.result(timeout=30) for future in futures]

        payout.refresh_from_db()
        self.earning.refresh_from_db()
        self.assertIn(payout.status, {
            Payout.Status.PAID,
            Payout.Status.FAILED,
        })
        if payout.status == Payout.Status.PAID:
            self.assertEqual(self.earning.paid_amount, Decimal("100.00"))
            self.assertEqual(
                PayoutEarningAllocation.objects.filter(payout=payout).count(),
                1,
            )
        else:
            self.assertEqual(self.earning.paid_amount, Decimal("0.00"))
            self.assertFalse(
                PayoutEarningAllocation.objects.filter(payout=payout).exists()
            )

    def test_concurrent_completion_retries_allocate_and_audit_once(self):
        payout = Payout.objects.create(
            creator=self.creator,
            amount=Decimal("100.00"),
            currency="USD",
            idempotency_key="pg-idempotent-completion",
        )
        barrier = threading.Barrier(2)

        def complete():
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                return mark_payout_paid(
                    payout=Payout.objects.get(pk=payout.pk)
                ).status
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda _: complete(), range(2)))

        self.earning.refresh_from_db()
        self.assertEqual(results, [Payout.Status.PAID, Payout.Status.PAID])
        self.assertEqual(self.earning.paid_amount, Decimal("100.00"))
        self.assertEqual(
            PayoutEarningAllocation.objects.filter(payout=payout).count(),
            1,
        )
        self.assertEqual(
            FinancialAuditEvent.objects.filter(
                entity_type="payout",
                entity_id=payout.pk,
                event_type="PAYOUT_PAID",
            ).count(),
            1,
        )

    def test_concurrent_payouts_cannot_overallocate_the_same_earning(self):
        payouts = [
            Payout.objects.create(
                creator=self.creator,
                amount=Decimal("60.00"),
                currency="USD",
                idempotency_key=f"pg-allocation-race-{index}",
            )
            for index in range(2)
        ]
        barrier = threading.Barrier(2)

        def complete(payout_id):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                mark_payout_paid(payout=Payout.objects.get(pk=payout_id))
                return "paid"
            except ValueError:
                return "rejected"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(complete, [payout.pk for payout in payouts]))

        self.earning.refresh_from_db()
        self.assertCountEqual(results, ["paid", "rejected"])
        self.assertEqual(self.earning.paid_amount, Decimal("60.00"))
        self.assertEqual(
            PayoutEarningAllocation.objects.aggregate(total=Sum("amount"))["total"],
            Decimal("60.00"),
        )

        unpaid_payout = Payout.objects.get(status=Payout.Status.REQUESTED)
        mark_payout_unpaid(
            payout=unpaid_payout,
            next_status=Payout.Status.CANCELLED,
            reason="Release losing concurrent reservation",
        )
        released = reserve_payout(
            creator=self.creator,
            amount=Decimal("40.00"),
            currency="USD",
            idempotency_key="pg-allocation-released-balance",
        )
        self.assertEqual(released.amount, Decimal("40.00"))

    def test_failed_and_cancelled_payouts_release_reservations(self):
        failed = reserve_payout(
            creator=self.creator,
            amount=Decimal("50.00"),
            currency="USD",
            idempotency_key="pg-failed-reservation",
        )
        mark_payout_unpaid(
            payout=failed,
            next_status=Payout.Status.FAILED,
            reason="Provider rejected the payout",
        )

        cancelled = reserve_payout(
            creator=self.creator,
            amount=Decimal("50.00"),
            currency="USD",
            idempotency_key="pg-cancelled-reservation",
        )
        mark_payout_unpaid(
            payout=cancelled,
            next_status=Payout.Status.CANCELLED,
            reason="Creator cancelled the request",
        )

        replacement = reserve_payout(
            creator=self.creator,
            amount=Decimal("100.00"),
            currency="USD",
            idempotency_key="pg-released-reservations-reused",
        )
        self.assertEqual(replacement.amount, Decimal("100.00"))
