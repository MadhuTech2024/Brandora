from django.contrib import admin

from .models import (
    CollaborationAgreement,
    CreatorEarning,
    FinancialAuditEvent,
    PaymentTransaction,
    Payout,
    Refund,
    PayoutEarningAllocation,
)


@admin.register(CollaborationAgreement)
class CollaborationAgreementAdmin(admin.ModelAdmin):
    list_display = ("id", "collaboration", "organization", "creator", "agreed_compensation", "currency", "status")
    readonly_fields = ("collaboration", "organization", "creator", "agreed_compensation", "currency", "agreement_source", "created_at", "updated_at")
    list_filter = ("status", "currency")


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = ("id", "agreement", "payer", "payee", "gross_amount", "currency", "status", "paid_at")
    readonly_fields = ("agreement", "payer", "payee", "gross_amount", "currency", "platform_fee", "net_creator_amount", "payment_provider", "provider_transaction_reference", "idempotency_key", "created_at", "updated_at")
    list_filter = ("status", "payment_provider", "currency")


@admin.register(CreatorEarning)
class CreatorEarningAdmin(admin.ModelAdmin):
    list_display = ("id", "creator", "collaboration", "net_amount", "currency", "status", "available_at")
    readonly_fields = ("creator", "collaboration", "payment_transaction", "gross_amount", "platform_fee", "net_amount", "currency", "created_at")
    list_filter = ("status", "currency")


@admin.register(Payout)
class PayoutAdmin(admin.ModelAdmin):
    list_display = ("id", "creator", "amount", "currency", "status", "requested_at", "completed_at")
    readonly_fields = ("creator", "amount", "currency", "idempotency_key", "requested_at")
    list_filter = ("status", "currency")


@admin.register(PayoutEarningAllocation)
class PayoutEarningAllocationAdmin(admin.ModelAdmin):
    list_display = ("id", "payout", "earning", "amount", "currency", "created_at")
    readonly_fields = ("payout", "earning", "amount", "currency", "created_at")


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = ("id", "original_transaction", "amount", "currency", "status", "requested_by", "created_at")
    readonly_fields = ("original_transaction", "amount", "currency", "idempotency_key", "requested_by", "created_at", "updated_at")
    list_filter = ("status", "currency")


@admin.register(FinancialAuditEvent)
class FinancialAuditEventAdmin(admin.ModelAdmin):
    list_display = ("id", "entity_type", "entity_id", "event_type", "actor", "correlation_id", "created_at")
    readonly_fields = ("entity_type", "entity_id", "event_type", "actor", "metadata", "correlation_id", "created_at")
    list_filter = ("entity_type", "event_type")
