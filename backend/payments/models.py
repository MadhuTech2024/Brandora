from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q


class CollaborationAgreement(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        SUPERSEDED = "SUPERSEDED", "Superseded"
        CANCELLED = "CANCELLED", "Cancelled"

    class Source(models.TextChoices):
        APPLICATION = "APPLICATION", "Accepted application"
        COLLABORATION = "COLLABORATION", "Collaboration"

    collaboration = models.ForeignKey(
        "collaborations.CollaborationRequest",
        on_delete=models.PROTECT,
        related_name="financial_agreements",
    )
    organization = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="payment_agreements",
    )
    creator = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="creator_payment_agreements",
    )
    agreed_compensation = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3, default="USD")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    agreement_source = models.CharField(
        max_length=20,
        choices=Source.choices,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=("creator", "status", "-created_at")),
            models.Index(fields=("organization", "status", "-created_at")),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("collaboration",),
                condition=Q(status="ACTIVE"),
                name="unique_active_collaboration_agreement",
            ),
            models.CheckConstraint(
                condition=Q(agreed_compensation__gt=0),
                name="agreement_compensation_positive",
            ),
        ]


class PaymentTransaction(models.Model):
    class Status(models.TextChoices):
        CREATED = "CREATED", "Created"
        PENDING = "PENDING", "Pending"
        PROCESSING = "PROCESSING", "Processing"
        SUCCEEDED = "SUCCEEDED", "Succeeded"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"
        REFUNDED = "REFUNDED", "Refunded"
        PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED", "Partially refunded"

    agreement = models.ForeignKey(
        CollaborationAgreement,
        on_delete=models.PROTECT,
        related_name="transactions",
    )
    payer = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="initiated_payment_transactions",
    )
    payee = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="received_payment_transactions",
    )
    gross_amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)
    platform_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    net_creator_amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_provider = models.CharField(max_length=50)
    provider_transaction_reference = models.CharField(
        max_length=255,
        blank=True,
    )
    idempotency_key = models.CharField(max_length=180, unique=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.CREATED,
    )
    failure_reason = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(fields=("payer", "status", "-created_at")),
            models.Index(fields=("payee", "status", "-created_at")),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(gross_amount__gt=0),
                name="payment_gross_positive",
            ),
            models.CheckConstraint(
                condition=Q(platform_fee__gte=0),
                name="payment_fee_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(net_creator_amount__gte=0),
                name="payment_net_nonnegative",
            ),
        ]


class CreatorEarning(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        AVAILABLE = "AVAILABLE", "Available"
        PAID_OUT = "PAID_OUT", "Paid out"
        REVERSED = "REVERSED", "Reversed"

    creator = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="creator_earnings",
    )
    collaboration = models.ForeignKey(
        "collaborations.CollaborationRequest",
        on_delete=models.PROTECT,
        related_name="creator_earnings",
    )
    payment_transaction = models.OneToOneField(
        PaymentTransaction,
        on_delete=models.PROTECT,
        related_name="earning",
    )
    gross_amount = models.DecimalField(max_digits=12, decimal_places=2)
    platform_fee = models.DecimalField(max_digits=12, decimal_places=2)
    net_amount = models.DecimalField(max_digits=12, decimal_places=2)
    paid_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    currency = models.CharField(max_length=3)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    available_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=("creator", "status", "-created_at")),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(gross_amount__gt=0),
                name="earning_gross_positive",
            ),
            models.CheckConstraint(
                condition=Q(platform_fee__gte=0),
                name="earning_fee_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(net_amount__gte=0),
                name="earning_net_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(paid_amount__gte=0),
                name="earning_paid_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(paid_amount__lte=models.F("net_amount")),
                name="earning_paid_not_over_net",
            ),
        ]


class Payout(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        PENDING = "PENDING", "Pending"
        PROCESSING = "PROCESSING", "Processing"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    creator = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="payout_requests",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.REQUESTED,
    )
    provider_reference = models.CharField(max_length=255, blank=True)
    idempotency_key = models.CharField(max_length=180, unique=True)
    failure_reason = models.CharField(max_length=500, blank=True)
    requested_at = models.DateTimeField(auto_now_add=True)
    processing_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-requested_at", "-pk")
        indexes = [
            models.Index(fields=("creator", "status", "-requested_at")),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="payout_amount_positive",
            ),
        ]


class PayoutEarningAllocation(models.Model):
    payout = models.ForeignKey(
        Payout,
        on_delete=models.PROTECT,
        related_name="earning_allocations",
    )
    earning = models.ForeignKey(
        CreatorEarning,
        on_delete=models.PROTECT,
        related_name="payout_allocations",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("payout", "earning"),
                name="unique_payout_earning_allocation",
            ),
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="payout_allocation_positive",
            ),
        ]


class Refund(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        PROCESSING = "PROCESSING", "Processing"
        SUCCEEDED = "SUCCEEDED", "Succeeded"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    original_transaction = models.ForeignKey(
        PaymentTransaction,
        on_delete=models.PROTECT,
        related_name="refunds",
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.REQUESTED,
    )
    provider_reference = models.CharField(max_length=255, blank=True)
    idempotency_key = models.CharField(max_length=180, unique=True)
    failure_reason = models.CharField(max_length=500, blank=True)
    requested_by = models.ForeignKey(
        "auth.User",
        on_delete=models.PROTECT,
        related_name="refund_requests",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="refund_amount_positive",
            ),
        ]


class FinancialAuditEvent(models.Model):
    entity_type = models.CharField(max_length=50)
    entity_id = models.PositiveBigIntegerField()
    event_type = models.CharField(max_length=80)
    actor = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        related_name="financial_audit_events",
        null=True,
        blank=True,
    )
    metadata = models.JSONField(default=dict, blank=True)
    correlation_id = models.CharField(max_length=180, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(fields=("entity_type", "entity_id", "-created_at")),
            models.Index(fields=("correlation_id", "-created_at")),
        ]
