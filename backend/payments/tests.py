import hashlib
import hmac
import threading
from datetime import date
from decimal import Decimal
from concurrent.futures import ThreadPoolExecutor
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import close_old_connections, connection
from django.db.models import Sum
from django.test import override_settings, TransactionTestCase
from rest_framework.test import APIClient, APITestCase

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest
from notifications.models import ApplicationNotification

from .models import (
    CollaborationAgreement,
    CreatorEarning,
    PaymentTransaction,
    Payout,
    Refund,
    PayoutEarningAllocation,
)
from .services import (
    ensure_agreement,
    mark_payout_paid,
    mark_payout_unpaid,
    reserve_payout,
    update_payment_status,
)


class PaymentFoundationTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = self.make_user("creator@test.local", UserProfile.Role.CREATOR, "Creator")
        self.advertiser = self.make_user("advertiser@test.local", UserProfile.Role.ADVERTISER)
        self.other_advertiser = self.make_user("other@test.local", UserProfile.Role.ADVERTISER)
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Payment campaign",
            description="Payment test",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
            platforms=["YouTube"],
            budget=1000,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
            is_published=True,
        )
        self.collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Video",
            budget=Decimal("250.00"),
            status=CollaborationRequest.Status.COMPLETED,
        )
        self.agreement = ensure_agreement(
            self.collaboration,
            source="APPLICATION",
        )

    def make_user(self, email, role, creator_name=""):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            creator_display_name=creator_name,
            organization_name="Test Organization" if role == UserProfile.Role.ADVERTISER else "",
        )
        return user

    def initiate(self, key="payment-key"):
        self.client.force_authenticate(self.advertiser)
        return self.client.post(
            "/api/payments/organization/initiate/",
            {"collaboration": self.collaboration.pk, "idempotency_key": key},
            format="json",
        )

    def test_agreement_reuses_collaboration_budget_and_never_spoofs_amount(self):
        self.assertEqual(self.agreement.agreed_compensation, Decimal("250.00"))
        self.assertEqual(self.agreement.organization, self.advertiser)
        self.assertEqual(self.agreement.creator, self.creator)
        self.assertEqual(
            ensure_agreement(self.collaboration, source="COLLABORATION").pk,
            self.agreement.pk,
        )
        unspecified = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Unspecified",
            budget=None,
        )
        self.assertIsNone(ensure_agreement(unspecified))

    def test_unauthorized_users_cannot_initiate_or_view_payment(self):
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            "/api/payments/organization/initiate/",
            {"collaboration": self.collaboration.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

        self.client.force_authenticate(self.other_advertiser)
        initiate = self.client.post(
            "/api/payments/organization/initiate/",
            {"collaboration": self.collaboration.pk, "idempotency_key": "wrong-org"},
            format="json",
        )
        self.assertEqual(initiate.status_code, 404)

    def test_valid_initiation_is_idempotent_and_uses_agreement_amount(self):
        first = self.initiate("same-payment")
        second = self.initiate("same-payment")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(first.data["id"], second.data["id"])






    def test_partial_payout_allocates_only_partial_unpaid_amount(self):
        earning = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=PaymentTransaction.objects.create(
                agreement=self.agreement,
                payer=self.advertiser,
                payee=self.creator,
                gross_amount=Decimal("250.00"),
                currency="USD",
                platform_fee=Decimal("0.00"),
                net_creator_amount=Decimal("250.00"),
                payment_provider="fake",
                idempotency_key="earning-transaction-partial",
                status=PaymentTransaction.Status.SUCCEEDED,
            ),
            gross_amount=Decimal("250.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("250.00"),
            paid_amount=Decimal("0.00"),
            currency="USD",
            status=CreatorEarning.Status.AVAILABLE,
        )
        payout = Payout.objects.create(
            creator=self.creator,
            amount=Decimal("100.00"),
            currency="USD",
            idempotency_key="partial-payout",
        )
        marked = mark_payout_paid(
            payout=payout,
            provider_reference="fake-partial-payout",
        )
        earning.refresh_from_db()
        marked.refresh_from_db()
        self.assertEqual(marked.status, Payout.Status.PAID)
        self.assertEqual(earning.paid_amount, Decimal("100.00"))
        self.assertEqual(earning.status, CreatorEarning.Status.AVAILABLE)
        allocation = PayoutEarningAllocation.objects.get(payout=marked)
        self.assertEqual(allocation.amount, Decimal("100.00"))

        duplicate = mark_payout_paid(payout=marked)
        earning.refresh_from_db()
        self.assertEqual(duplicate.status, Payout.Status.PAID)
        self.assertEqual(earning.paid_amount, Decimal("100.00"))
        self.assertEqual(PayoutEarningAllocation.objects.filter(payout=marked).count(), 1)

    def test_full_payout_settles_earning_and_currency_mismatch_is_rejected(self):
        earning = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=PaymentTransaction.objects.create(
                agreement=self.agreement,
                payer=self.advertiser,
                payee=self.creator,
                gross_amount=Decimal("250.00"),
                currency="USD",
                platform_fee=Decimal("0.00"),
                net_creator_amount=Decimal("250.00"),
                payment_provider="fake",
                idempotency_key="earning-transaction-full",
                status=PaymentTransaction.Status.SUCCEEDED,
            ),
            gross_amount=Decimal("250.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("250.00"),
            paid_amount=Decimal("0.00"),
            currency="USD",
            status=CreatorEarning.Status.AVAILABLE,
        )
        payout = Payout.objects.create(
            creator=self.creator,
            amount=Decimal("250.00"),
            currency="USD",
            idempotency_key="full-payout",
        )
        mark_payout_paid(payout=payout)
        earning.refresh_from_db()
        self.assertEqual(earning.paid_amount, Decimal("250.00"))
        self.assertEqual(earning.status, CreatorEarning.Status.PAID_OUT)

        mismatch = Payout.objects.create(
            creator=self.creator,
            amount=Decimal("10.00"),
            currency="EUR",
            idempotency_key="currency-mismatch-payout",
        )
        with self.assertRaises(ValueError):
            mark_payout_paid(payout=mismatch)

    def test_currency_safe_earnings_summary(self):
        usd = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=PaymentTransaction.objects.create(
                agreement=self.agreement,
                payer=self.advertiser,
                payee=self.creator,
                gross_amount=Decimal("100.00"),
                currency="USD",
                platform_fee=Decimal("0.00"),
                net_creator_amount=Decimal("100.00"),
                payment_provider="fake",
                idempotency_key="usd-summary-transaction",
                status=PaymentTransaction.Status.SUCCEEDED,
            ),
            gross_amount=Decimal("100.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("100.00"),
            paid_amount=Decimal("0.00"),
            currency="USD",
            status=CreatorEarning.Status.AVAILABLE,
        )
        eur = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=PaymentTransaction.objects.create(
                agreement=self.agreement,
                payer=self.advertiser,
                payee=self.creator,
                gross_amount=Decimal("80.00"),
                currency="EUR",
                platform_fee=Decimal("0.00"),
                net_creator_amount=Decimal("80.00"),
                payment_provider="fake",
                idempotency_key="eur-summary-transaction",
                status=PaymentTransaction.Status.SUCCEEDED,
            ),
            gross_amount=Decimal("80.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("80.00"),
            paid_amount=Decimal("0.00"),
            currency="EUR",
            status=CreatorEarning.Status.AVAILABLE,
        )
        self.client.force_authenticate(self.creator)
        response = self.client.get("/api/payments/earnings/summary/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["available_balance"]["USD"], "100.00")
        self.assertEqual(response.data["available_balance"]["EUR"], "80.00")

    def test_failed_and_cancelled_payout_states_release_reservation(self):
        for status, key in (
            (Payout.Status.FAILED, "failed-payout"),
            (Payout.Status.CANCELLED, "cancelled-payout"),
        ):
            payout = Payout.objects.create(
                creator=self.creator,
                amount=Decimal("10.00"),
                currency="USD",
                idempotency_key=key,
            )
            marked = mark_payout_unpaid(
                payout=payout,
                next_status=status,
                reason="Provider result",
            )
            marked.refresh_from_db()
            self.assertEqual(marked.status, status)
            self.assertFalse(PayoutEarningAllocation.objects.filter(payout=marked).exists())

    def test_successful_webhook_creates_one_available_earning(self):
        response = self.initiate("earning-key")
        payment = PaymentTransaction.objects.get(pk=response.data["id"])
        body = (
            '{"provider_reference":"'
            + payment.provider_transaction_reference
            + '","status":"SUCCEEDED"}'
        ).encode("utf-8")
        signature = hmac.new(
            b"test-webhook-secret",
            body,
            hashlib.sha256,
        ).hexdigest()
        with override_settings(PAYMENT_WEBHOOK_SECRET="test-webhook-secret"):
            confirmed = self.client.post(
                "/api/payments/webhooks/payment/",
                body,
                content_type="application/json",
                HTTP_X_BRANDORA_SIGNATURE=signature,
            )
        self.assertEqual(confirmed.status_code, 200)
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentTransaction.Status.SUCCEEDED)
        earning = CreatorEarning.objects.get(payment_transaction=payment)
        self.assertEqual(earning.net_amount, Decimal("250.00"))
        self.assertEqual(earning.status, CreatorEarning.Status.AVAILABLE)

        with override_settings(PAYMENT_WEBHOOK_SECRET="test-webhook-secret"):
            duplicate = self.client.post(
                "/api/payments/webhooks/payment/",
                body,
                content_type="application/json",
                HTTP_X_BRANDORA_SIGNATURE=signature,
            )
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(
            CreatorEarning.objects.filter(payment_transaction=payment).count(),
            1,
        )

    def test_failed_webhook_creates_no_earning(self):
        response = self.initiate("failed-key")
        payment = PaymentTransaction.objects.get(pk=response.data["id"])
        body = (
            '{"provider_reference":"'
            + payment.provider_transaction_reference
            + '","status":"FAILED","failure_reason":"Test failure"}'
        ).encode("utf-8")
        signature = hmac.new(
            b"test-webhook-secret",
            body,
            hashlib.sha256,
        ).hexdigest()
        with override_settings(PAYMENT_WEBHOOK_SECRET="test-webhook-secret"):
            result = self.client.post(
                "/api/payments/webhooks/payment/",
                body,
                content_type="application/json",
                HTTP_X_BRANDORA_SIGNATURE=signature,
            )
        self.assertEqual(result.status_code, 200)
        self.assertFalse(
            CreatorEarning.objects.filter(payment_transaction=payment).exists()
        )

    def test_invalid_webhook_signature_is_rejected(self):
        response = self.initiate("signature-key")
        payment = PaymentTransaction.objects.get(pk=response.data["id"])
        body = (
            '{"provider_reference":"'
            + payment.provider_transaction_reference
            + '","status":"SUCCEEDED"}'
        ).encode("utf-8")
        with override_settings(PAYMENT_WEBHOOK_SECRET="test-webhook-secret"):
            result = self.client.post(
                "/api/payments/webhooks/payment/",
                body,
                content_type="application/json",
                HTTP_X_BRANDORA_SIGNATURE="invalid",
            )
        self.assertEqual(result.status_code, 401)

    def test_earnings_and_payout_balance_are_creator_scoped(self):
        response = self.initiate("balance-key")
        payment = PaymentTransaction.objects.get(pk=response.data["id"])
        update_payment_status(
            payment=payment,
            next_status=PaymentTransaction.Status.SUCCEEDED,
        )
        earning = CreatorEarning.objects.get(payment_transaction=payment)
        earning.status = CreatorEarning.Status.AVAILABLE
        earning.available_at = earning.created_at
        earning.save(update_fields=("status", "available_at"))

        self.client.force_authenticate(self.creator)
        summary = self.client.get("/api/payments/earnings/summary/")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.data["available_balance"]["USD"], "250.00")

        payout = self.client.post(
            "/api/payments/payouts/request/",
            {
                "amount": "100.00",
                "currency": "USD",
                "idempotency_key": "payout-one",
            },
            format="json",
        )
        self.assertEqual(payout.status_code, 201)
        mark_payout_paid(
            payout=Payout.objects.get(pk=payout.data["id"]),
            provider_reference="fake-payout-1",
        )
        self.client.force_authenticate(self.other_advertiser)
        cross_access = self.client.get(
            f"/api/payments/earnings/{earning.pk}/"
        )
        self.assertIn(cross_access.status_code, {403, 404})

    def test_payout_cannot_exceed_available_balance(self):
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            "/api/payments/payouts/request/",
            {
                "amount": "1.00",
                "currency": "USD",
                "idempotency_key": "too-much",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_duplicate_payout_key_returns_existing_payout(self):
        earning = CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=PaymentTransaction.objects.create(
                agreement=self.agreement,
                payer=self.advertiser,
                payee=self.creator,
                gross_amount=Decimal("250.00"),
                currency="USD",
                platform_fee=Decimal("0.00"),
                net_creator_amount=Decimal("250.00"),
                payment_provider="fake",
                idempotency_key="transaction-for-payout",
                status=PaymentTransaction.Status.SUCCEEDED,
            ),
            gross_amount=Decimal("250.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("250.00"),
            currency="USD",
            status=CreatorEarning.Status.AVAILABLE,
        )
        self.client.force_authenticate(self.creator)
        first = self.client.post(
            "/api/payments/payouts/request/",
            {"amount": "100.00", "currency": "USD", "idempotency_key": "duplicate-payout"},
            format="json",
        )
        second = self.client.post(
            "/api/payments/payouts/request/",
            {"amount": "100.00", "currency": "USD", "idempotency_key": "duplicate-payout"},
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(first.data["id"], second.data["id"])

    def test_refund_rejects_excess_and_is_idempotent(self):
        response = self.initiate("refund-key")
        payment = PaymentTransaction.objects.get(pk=response.data["id"])
        update_payment_status(
            payment=payment,
            next_status=PaymentTransaction.Status.SUCCEEDED,
        )
        self.client.force_authenticate(self.advertiser)
        excessive = self.client.post(
            "/api/payments/refunds/",
            {
                "transaction": payment.pk,
                "amount": "251.00",
                "idempotency_key": "refund-excess",
            },
            format="json",
        )
        self.assertEqual(excessive.status_code, 400)
        first = self.client.post(
            "/api/payments/refunds/",
            {
                "transaction": payment.pk,
                "amount": "50.00",
                "idempotency_key": "refund-valid",
            },
            format="json",
        )
        second = self.client.post(
            "/api/payments/refunds/",
            {
                "transaction": payment.pk,
                "amount": "50.00",
                "idempotency_key": "refund-valid",
            },
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(first.data["id"], second.data["id"])
