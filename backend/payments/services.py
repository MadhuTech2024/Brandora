import hashlib
import hmac
import uuid
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from collaborations.models import CollaborationRequest
from notifications.models import ApplicationNotification
from notifications.services import create_notification

from .models import (
    CollaborationAgreement,
    CreatorEarning,
    FinancialAuditEvent,
    PaymentTransaction,
    Payout,
    PayoutEarningAllocation,
)


PLATFORM_FEE = Decimal("0.00")
SUPPORTED_CURRENCIES = {"USD"}


PAYMENT_TRANSITIONS = {
    PaymentTransaction.Status.CREATED: {
        PaymentTransaction.Status.PENDING,
        PaymentTransaction.Status.CANCELLED,
    },
    PaymentTransaction.Status.PENDING: {
        PaymentTransaction.Status.PROCESSING,
        PaymentTransaction.Status.SUCCEEDED,
        PaymentTransaction.Status.FAILED,
        PaymentTransaction.Status.CANCELLED,
    },
    PaymentTransaction.Status.PROCESSING: {
        PaymentTransaction.Status.SUCCEEDED,
        PaymentTransaction.Status.FAILED,
        PaymentTransaction.Status.CANCELLED,
    },
    PaymentTransaction.Status.FAILED: {
        PaymentTransaction.Status.PENDING,
    },
    PaymentTransaction.Status.SUCCEEDED: {
        PaymentTransaction.Status.REFUNDED,
        PaymentTransaction.Status.PARTIALLY_REFUNDED,
    },
    PaymentTransaction.Status.CANCELLED: set(),
    PaymentTransaction.Status.REFUNDED: set(),
    PaymentTransaction.Status.PARTIALLY_REFUNDED: {
        PaymentTransaction.Status.REFUNDED,
        PaymentTransaction.Status.PARTIALLY_REFUNDED,
    },
}


class PaymentProviderError(Exception):
    pass


class PaymentProvider:
    name = "fake"

    def initiate(self, *, transaction_id, amount, currency, idempotency_key):
        return {
            "status": "PENDING",
            "provider_reference": f"fake_payment_{transaction_id}",
        }

    def verify_webhook(self, body, signature):
        secret = getattr(settings, "PAYMENT_WEBHOOK_SECRET", "")
        if not secret:
            return False
        expected = hmac.new(
            secret.encode("utf-8"),
            body,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, signature or "")


class ProviderUnavailable(PaymentProviderError):
    pass


def get_payment_provider():
    provider_name = getattr(settings, "PAYMENT_PROVIDER", "fake")
    if provider_name != "fake":
        raise ProviderUnavailable(
            "Real payment processing is not configured."
        )
    return PaymentProvider()


def audit(*, entity_type, entity_id, event_type, actor=None, metadata=None, correlation_id=""):
    return FinancialAuditEvent.objects.create(
        entity_type=entity_type,
        entity_id=entity_id,
        event_type=event_type,
        actor=actor,
        metadata=metadata or {},
        correlation_id=correlation_id,
    )


def ensure_agreement(collaboration, *, source="COLLABORATION"):
    if collaboration.budget is None:
        return None
    amount = Decimal(collaboration.budget)
    if amount <= 0:
        return None
    agreement = CollaborationAgreement.objects.filter(
        collaboration=collaboration,
        status=CollaborationAgreement.Status.ACTIVE,
    ).first()
    if agreement:
        return agreement
    return CollaborationAgreement.objects.create(
        collaboration=collaboration,
        organization=collaboration.advertiser,
        creator=collaboration.creator,
        agreed_compensation=amount.quantize(Decimal("0.01")),
        currency=getattr(settings, "PAYMENT_DEFAULT_CURRENCY", "USD"),
        status=CollaborationAgreement.Status.ACTIVE,
        agreement_source=source,
    )


@transaction.atomic
def reserve_payout(*, creator, amount, currency, idempotency_key):
    existing = Payout.objects.select_for_update().filter(
        idempotency_key=idempotency_key
    ).first()
    if existing:
        if existing.creator_id != creator.pk:
            raise ValueError("The payout idempotency key belongs to another creator.")
        return existing

    earnings = list(
        CreatorEarning.objects.select_for_update().filter(
            creator=creator,
            status=CreatorEarning.Status.AVAILABLE,
            currency=currency,
        ).order_by("pk")
    )
    available = sum(
        (earning.net_amount - earning.paid_amount for earning in earnings),
        Decimal("0"),
    )
    reserved = Payout.objects.select_for_update().filter(
        creator=creator,
        currency=currency,
        status__in={
            Payout.Status.REQUESTED,
            Payout.Status.PENDING,
            Payout.Status.PROCESSING,
        },
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
    spendable = available - reserved
    if amount > spendable:
        raise ValueError("The requested amount exceeds your available balance.")

    payout = Payout.objects.create(
        creator=creator,
        amount=amount,
        currency=currency,
        idempotency_key=idempotency_key,
        status=Payout.Status.REQUESTED,
    )
    audit(
        entity_type="payout",
        entity_id=payout.pk,
        event_type="PAYOUT_REQUESTED",
        actor=creator,
        correlation_id=idempotency_key,
    )
    create_notification(
        recipient_id=creator.pk,
        actor=creator,
        event_type=ApplicationNotification.EventType.PAYOUT_REQUESTED,
        event_key=f"payout:{payout.pk}:requested",
        title="Payout requested",
        description="A creator payout request was submitted.",
        related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
        related_entity_id=0,
    )
    return payout


@transaction.atomic
def initiate_payment(*, agreement, actor, idempotency_key):
    if actor.pk != agreement.organization_id:
        raise PermissionError("Only the organization can initiate payment.")
    if agreement.status != CollaborationAgreement.Status.ACTIVE:
        raise ValueError("The financial agreement is not active.")

    existing = PaymentTransaction.objects.select_for_update().filter(
        idempotency_key=idempotency_key
    ).first()
    if existing:
        if (
            existing.agreement_id != agreement.pk
            or existing.payer_id != agreement.organization_id
            or existing.payee_id != agreement.creator_id
        ):
            raise ValueError("The idempotency key belongs to a different payment.")
        return existing

    gross = agreement.agreed_compensation
    net = gross - PLATFORM_FEE
    provider = get_payment_provider()
    payment = PaymentTransaction.objects.create(
        agreement=agreement,
        payer=agreement.organization,
        payee=agreement.creator,
        gross_amount=gross,
        currency=agreement.currency,
        platform_fee=PLATFORM_FEE,
        net_creator_amount=net,
        payment_provider=provider.name,
        idempotency_key=idempotency_key,
        status=PaymentTransaction.Status.CREATED,
    )
    audit(
        entity_type="payment_transaction",
        entity_id=payment.pk,
        event_type="PAYMENT_CREATED",
        actor=actor,
        correlation_id=idempotency_key,
    )
    provider_result = provider.initiate(
        transaction_id=payment.pk,
        amount=gross,
        currency=agreement.currency,
        idempotency_key=idempotency_key,
    )
    payment.status = PaymentTransaction.Status.PENDING
    payment.provider_transaction_reference = provider_result.get(
        "provider_reference",
        "",
    )
    payment.save(update_fields=("status", "provider_transaction_reference", "updated_at"))
    audit(
        entity_type="payment_transaction",
        entity_id=payment.pk,
        event_type="PAYMENT_PENDING",
        actor=actor,
        correlation_id=idempotency_key,
    )
    create_notification(
        recipient_id=agreement.organization_id,
        actor=actor,
        event_type=ApplicationNotification.EventType.PAYMENT_INITIATED,
        event_key=f"payment:{payment.pk}:initiated",
        title="Payment initiated",
        description="A collaboration payment was initiated.",
        related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
        related_entity_id=agreement.collaboration_id,
    )
    create_notification(
        recipient_id=agreement.creator_id,
        actor=actor,
        event_type=ApplicationNotification.EventType.PAYMENT_INITIATED,
        event_key=f"payment:{payment.pk}:creator-notified",
        title="Payment initiated",
        description="An organization initiated payment for a collaboration.",
        related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
        related_entity_id=agreement.collaboration_id,
    )
    return payment


@transaction.atomic
def mark_payout_paid(*, payout, actor=None, provider_reference=""):
    payout = Payout.objects.select_for_update().get(pk=payout.pk)
    if payout.status == Payout.Status.PAID:
        return payout
    if payout.status not in {
        Payout.Status.REQUESTED,
        Payout.Status.PENDING,
        Payout.Status.PROCESSING,
    }:
        raise ValueError("Only an active payout request can be completed.")
    payout.status = Payout.Status.PAID
    payout.provider_reference = provider_reference[:255]
    payout.completed_at = timezone.now()
    payout.save(update_fields=("status", "provider_reference", "completed_at"))
    audit(
        entity_type="payout",
        entity_id=payout.pk,
        event_type="PAYOUT_PAID",
        actor=actor,
        correlation_id=payout.idempotency_key,
    )
    remaining = payout.amount
    earnings = CreatorEarning.objects.select_for_update().filter(
        creator=payout.creator,
        currency=payout.currency,
        status=CreatorEarning.Status.AVAILABLE,
    ).order_by("created_at", "pk")
    for earning in earnings:
        if remaining <= 0:
            break
        unpaid = earning.net_amount - earning.paid_amount
        if unpaid <= 0:
            continue
        allocated = min(unpaid, remaining)
        if allocated <= 0:
            continue
        PayoutEarningAllocation.objects.create(
            payout=payout,
            earning=earning,
            amount=allocated,
            currency=payout.currency,
        )
        earning.paid_amount = earning.paid_amount + allocated
        if earning.paid_amount >= earning.net_amount:
            earning.status = CreatorEarning.Status.PAID_OUT
        earning.save(update_fields=("paid_amount", "status"))
        remaining -= allocated
    if remaining != Decimal("0"):
        raise ValueError("Payout exceeds the creator's available earning balance.")
    create_notification(
        recipient_id=payout.creator_id,
        actor=actor,
        event_type=ApplicationNotification.EventType.PAYOUT_COMPLETED,
        event_key=f"payout:{payout.pk}:paid",
        title="Payout completed",
        description="A creator payout was completed.",
        related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
        related_entity_id=0,
    )
    return payout


@transaction.atomic
def mark_payout_unpaid(*, payout, next_status, actor=None, reason=""):
    payout = Payout.objects.select_for_update().get(pk=payout.pk)
    if payout.status in {
        Payout.Status.PAID,
        Payout.Status.FAILED,
        Payout.Status.CANCELLED,
    }:
        return payout
    if next_status not in {
        Payout.Status.FAILED,
        Payout.Status.CANCELLED,
    }:
        raise ValueError("Unsupported payout release status.")
    payout.status = next_status
    payout.failure_reason = reason[:500]
    payout.save(update_fields=("status", "failure_reason"))
    audit(
        entity_type="payout",
        entity_id=payout.pk,
        event_type=f"PAYOUT_{next_status}",
        actor=actor,
        correlation_id=payout.idempotency_key,
    )
    if next_status == Payout.Status.FAILED:
        create_notification(
            recipient_id=payout.creator_id,
            actor=actor,
            event_type=ApplicationNotification.EventType.PAYOUT_FAILED,
            event_key=f"payout:{payout.pk}:failed",
            title="Payout failed",
            description="A creator payout request failed.",
            related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
            related_entity_id=0,
        )
    return payout


@transaction.atomic
def update_payment_status(*, payment, next_status, actor=None, failure_reason="", provider_reference=""):
    payment = PaymentTransaction.objects.select_for_update().get(pk=payment.pk)
    allowed = PAYMENT_TRANSITIONS.get(payment.status, set())
    if next_status not in allowed:
        raise ValueError(
            f"Cannot transition payment from {payment.status} to {next_status}."
        )
    old_status = payment.status
    payment.status = next_status
    if failure_reason:
        payment.failure_reason = failure_reason[:500]
    if provider_reference:
        payment.provider_transaction_reference = provider_reference[:255]
    if next_status == PaymentTransaction.Status.SUCCEEDED:
        payment.paid_at = timezone.now()
    payment.save(update_fields=("status", "failure_reason", "provider_transaction_reference", "paid_at", "updated_at"))
    audit(
        entity_type="payment_transaction",
        entity_id=payment.pk,
        event_type=f"PAYMENT_{next_status}",
        actor=actor,
        metadata={"previous_status": old_status},
        correlation_id=payment.idempotency_key,
    )

    if next_status == PaymentTransaction.Status.SUCCEEDED:
        earning, created = CreatorEarning.objects.get_or_create(
            payment_transaction=payment,
            defaults={
                "creator": payment.payee,
                "collaboration": payment.agreement.collaboration,
                "gross_amount": payment.gross_amount,
                "platform_fee": payment.platform_fee,
                "net_amount": payment.net_creator_amount,
                "currency": payment.currency,
                "status": (
                    CreatorEarning.Status.AVAILABLE
                    if payment.agreement.collaboration.status
                    == CollaborationRequest.Status.COMPLETED
                    else CreatorEarning.Status.PENDING
                ),
                "available_at": (
                    timezone.now()
                    if payment.agreement.collaboration.status
                    == CollaborationRequest.Status.COMPLETED
                    else None
                ),
            },
        )
        if created:
            audit(
                entity_type="creator_earning",
                entity_id=earning.pk,
                event_type="EARNING_CREATED",
                correlation_id=payment.idempotency_key,
            )
        create_notification(
            recipient_id=payment.payee_id,
            actor=actor,
            event_type=ApplicationNotification.EventType.PAYMENT_CONFIRMED,
            event_key=f"payment:{payment.pk}:confirmed",
            title="Payment confirmed",
            description="A collaboration payment was confirmed.",
            related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
            related_entity_id=payment.agreement.collaboration_id,
        )
    elif next_status == PaymentTransaction.Status.FAILED:
        create_notification(
            recipient_id=payment.payer_id,
            actor=actor,
            event_type=ApplicationNotification.EventType.PAYMENT_FAILED,
            event_key=f"payment:{payment.pk}:failed",
            title="Payment failed",
            description="A collaboration payment failed.",
            related_entity_type=ApplicationNotification.RelatedEntityType.COLLABORATION,
            related_entity_id=payment.agreement.collaboration_id,
        )
    return payment
