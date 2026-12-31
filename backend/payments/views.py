import json
import uuid
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from notifications.models import ApplicationNotification
from notifications.services import create_notification

from .models import (
    CollaborationAgreement,
    CreatorEarning,
    PaymentTransaction,
    Payout,
    Refund,
)
from .services import (
    SUPPORTED_CURRENCIES,
    audit,
    get_payment_provider,
    initiate_payment,
    reserve_payout,
    update_payment_status,
)


class FinancialPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "limit"
    max_page_size = 100


def money(value):
    return str((value or Decimal("0")).quantize(Decimal("0.01")))


def creator_role(user):
    return getattr(getattr(user, "profile", None), "role", None) == UserProfile.Role.CREATOR


def advertiser_role(user):
    return getattr(getattr(user, "profile", None), "role", None) == UserProfile.Role.ADVERTISER


def currency_totals(queryset, amount_field):
    totals = {}
    for row in queryset.values("currency").annotate(total=Sum(amount_field)):
        totals[row["currency"]] = money(row["total"] or Decimal("0"))
    return totals


def available_earning_totals(queryset):
    totals = {}
    for earning in queryset.filter(status=CreatorEarning.Status.AVAILABLE):
        unpaid = earning.net_amount - earning.paid_amount
        if unpaid <= 0:
            continue
        totals[earning.currency] = totals.get(
            earning.currency,
            Decimal("0"),
        ) + unpaid
    return {
        currency: money(amount)
        for currency, amount in totals.items()
    }


class CreatorEarningsSummaryView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not creator_role(request.user):
            raise PermissionDenied("Creator access is required.")
        earnings = CreatorEarning.objects.filter(creator=request.user)
        total_confirmed = {}
        for earning in earnings.exclude(status=CreatorEarning.Status.PENDING):
            total_confirmed[earning.currency] = (
                total_confirmed.get(earning.currency, Decimal("0"))
                + earning.net_amount
            )
        available = available_earning_totals(earnings)
        available_values = {
            currency: Decimal(value)
            for currency, value in available.items()
        }
        reserved = {}
        for payout in Payout.objects.filter(
            creator=request.user,
            status__in={
                Payout.Status.REQUESTED,
                Payout.Status.PENDING,
                Payout.Status.PROCESSING,
            },
        ):
            reserved[payout.currency] = (
                reserved.get(payout.currency, Decimal("0")) + payout.amount
            )
        available_after_reservation = {}
        currencies = set(available_values) | set(reserved)
        for currency in sorted(currencies):
            available_after_reservation[currency] = money(
                max(
                    Decimal("0"),
                    available_values.get(currency, Decimal("0"))
                    - reserved.get(currency, Decimal("0")),
                )
            )
        pending = {}
        for earning in earnings.filter(status=CreatorEarning.Status.PENDING):
            pending[earning.currency] = (
                pending.get(earning.currency, Decimal("0")) + earning.net_amount
            )
        payouts = Payout.objects.filter(creator=request.user)
        return Response({
            "total_confirmed": {
                currency: money(amount)
                for currency, amount in total_confirmed.items()
            },
            "available_balance": available_after_reservation,
            "pending_earnings": {
                currency: money(amount)
                for currency, amount in pending.items()
            },
            "payouts_in_progress": currency_totals(
                payouts.filter(status__in={
                    Payout.Status.REQUESTED,
                    Payout.Status.PENDING,
                    Payout.Status.PROCESSING,
                }),
                "amount",
            ),
            "completed_payouts": currency_totals(
                payouts.filter(status=Payout.Status.PAID),
                "amount",
            ),
            "failed_payouts": currency_totals(
                payouts.filter(status=Payout.Status.FAILED),
                "amount",
            ),
        })


class CreatorEarningsListView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not creator_role(request.user):
            raise PermissionDenied("Creator access is required.")
        queryset = CreatorEarning.objects.filter(
            creator=request.user
        ).select_related("collaboration", "payment_transaction")
        paginator = FinancialPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "collaboration": item.collaboration_id,
                "gross_amount": money(item.gross_amount),
                "platform_fee": money(item.platform_fee),
                "net_amount": money(item.net_amount),
                "paid_amount": money(item.paid_amount),
                "unpaid_amount": money(item.net_amount - item.paid_amount),
                "currency": item.currency,
                "status": item.status,
                "created_at": item.created_at,
                "available_at": item.available_at,
            }
            for item in page or queryset
        ])


class CreatorEarningDetailView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, earning_id):
        earning = CreatorEarning.objects.select_related(
            "collaboration",
            "payment_transaction",
        ).filter(pk=earning_id, creator=request.user).first()
        if earning is None:
            return Response({"detail": "Earning not found."}, status=404)
        return Response({
            "id": earning.pk,
            "collaboration": earning.collaboration_id,
            "gross_amount": money(earning.gross_amount),
            "platform_fee": money(earning.platform_fee),
            "net_amount": money(earning.net_amount),
            "paid_amount": money(earning.paid_amount),
            "unpaid_amount": money(earning.net_amount - earning.paid_amount),
            "currency": earning.currency,
            "status": earning.status,
            "created_at": earning.created_at,
            "available_at": earning.available_at,
        })


class OrganizationPaymentListView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not advertiser_role(request.user):
            raise PermissionDenied("Organization access is required.")
        queryset = PaymentTransaction.objects.filter(
            payer=request.user
        ).select_related(
            "agreement",
            "agreement__collaboration",
            "agreement__creator",
            "agreement__creator__profile",
        )
        paginator = FinancialPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "collaboration": item.agreement.collaboration_id,
                "creator_name": (
                    item.agreement.creator.profile.creator_display_name
                    if getattr(item.agreement.creator, "profile", None)
                    else item.agreement.creator.username
                ),
                "gross_amount": money(item.gross_amount),
                "currency": item.currency,
                "status": item.status,
                "provider_reference": item.provider_transaction_reference,
                "paid_at": item.paid_at,
                "created_at": item.created_at,
            }
            for item in page or queryset
        ])


class OrganizationPaymentDetailView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, transaction_id):
        payment = PaymentTransaction.objects.select_related(
            "agreement",
            "agreement__collaboration",
            "agreement__creator",
        ).filter(pk=transaction_id, payer=request.user).first()
        if payment is None:
            return Response({"detail": "Payment not found."}, status=404)
        return Response({
            "id": payment.pk,
            "collaboration": payment.agreement.collaboration_id,
            "gross_amount": money(payment.gross_amount),
            "platform_fee": money(payment.platform_fee),
            "net_creator_amount": money(payment.net_creator_amount),
            "currency": payment.currency,
            "status": payment.status,
            "provider_reference": payment.provider_transaction_reference,
            "paid_at": payment.paid_at,
            "created_at": payment.created_at,
        })


class PaymentInitiateView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        if not advertiser_role(request.user):
            raise PermissionDenied("Organization access is required.")
        collaboration_id = request.data.get("collaboration")
        if not isinstance(collaboration_id, int):
            raise ValidationError({"collaboration": "A collaboration ID is required."})
        agreement = CollaborationAgreement.objects.select_related(
            "collaboration",
            "organization",
            "creator",
        ).filter(
            collaboration_id=collaboration_id,
            organization=request.user,
            status=CollaborationAgreement.Status.ACTIVE,
        ).first()
        if agreement is None:
            return Response(
                {"detail": "No active financial agreement was found."},
                status=404,
            )
        idempotency_key = str(request.data.get("idempotency_key", "")).strip()
        if not idempotency_key:
            idempotency_key = str(uuid.uuid4())
        try:
            payment = initiate_payment(
                agreement=agreement,
                actor=request.user,
                idempotency_key=idempotency_key[:180],
            )
        except (PermissionError, ValueError) as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        return Response({
            "id": payment.pk,
            "collaboration": payment.agreement.collaboration_id,
            "gross_amount": money(payment.gross_amount),
            "currency": payment.currency,
            "status": payment.status,
            "provider_reference": payment.provider_transaction_reference,
            "provider": "fake",
        }, status=201)


class PayoutListView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not creator_role(request.user):
            raise PermissionDenied("Creator access is required.")
        queryset = Payout.objects.filter(creator=request.user)
        paginator = FinancialPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "amount": money(item.amount),
                "currency": item.currency,
                "status": item.status,
                "provider_reference": item.provider_reference,
                "requested_at": item.requested_at,
                "completed_at": item.completed_at,
            }
            for item in page or queryset
        ])


class PayoutRequestView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        if not creator_role(request.user):
            raise PermissionDenied("Creator access is required.")
        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError, ValueError) as exc:
            raise ValidationError({"amount": "Enter a valid positive amount."}) from exc
        if amount <= 0:
            raise ValidationError({"amount": "Enter a positive amount."})
        amount = amount.quantize(Decimal("0.01"))
        currency = str(request.data.get("currency", "USD")).upper()
        if currency not in SUPPORTED_CURRENCIES:
            raise ValidationError({"currency": "Unsupported currency."})
        idempotency_key = str(request.data.get("idempotency_key", "")).strip()
        if not idempotency_key:
            raise ValidationError({"idempotency_key": "An idempotency key is required."})

        try:
            payout = reserve_payout(
                creator=request.user,
                amount=amount,
                currency=currency,
                idempotency_key=idempotency_key[:180],
            )
        except ValueError as exc:
            raise ValidationError({"amount": str(exc)}) from exc
        return Response({
            "id": payout.pk,
            "amount": money(payout.amount),
            "currency": payout.currency,
            "status": payout.status,
            "requested_at": payout.requested_at,
        }, status=201)


class PayoutDetailView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, payout_id):
        payout = Payout.objects.filter(pk=payout_id, creator=request.user).first()
        if payout is None:
            return Response({"detail": "Payout not found."}, status=404)
        return Response({
            "id": payout.pk,
            "amount": money(payout.amount),
            "currency": payout.currency,
            "status": payout.status,
            "provider_reference": payout.provider_reference,
            "requested_at": payout.requested_at,
            "processing_at": payout.processing_at,
            "completed_at": payout.completed_at,
        })


class PaymentRefundView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not advertiser_role(request.user):
            raise PermissionDenied("Organization access is required.")
        refunds = Refund.objects.filter(
            original_transaction__payer=request.user
        ).select_related("original_transaction")
        paginator = FinancialPagination()
        page = paginator.paginate_queryset(refunds, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "transaction": item.original_transaction_id,
                "amount": money(item.amount),
                "currency": item.currency,
                "status": item.status,
                "provider_reference": item.provider_reference,
                "created_at": item.created_at,
            }
            for item in page or refunds
        ])

    def post(self, request):
        if not advertiser_role(request.user):
            raise PermissionDenied("Organization access is required.")
        transaction_id = request.data.get("transaction")
        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError, ValueError) as exc:
            raise ValidationError({"amount": "Enter a valid positive amount."}) from exc
        if amount <= 0:
            raise ValidationError({"amount": "Enter a positive amount."})
        amount = amount.quantize(Decimal("0.01"))
        payment = PaymentTransaction.objects.select_for_update().filter(
            pk=transaction_id,
            payer=request.user,
        ).first()
        if payment is None:
            return Response({"detail": "Payment not found."}, status=404)
        if payment.status not in {
            PaymentTransaction.Status.SUCCEEDED,
            PaymentTransaction.Status.PARTIALLY_REFUNDED,
        }:
            raise ValidationError({"transaction": "Only a successful payment can be refunded."})
        refunded = payment.refunds.filter(
            status__in={
                Refund.Status.REQUESTED,
                Refund.Status.PROCESSING,
                Refund.Status.SUCCEEDED,
            }
        ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        if amount > payment.gross_amount - refunded:
            raise ValidationError({"amount": "Refund exceeds the remaining refundable amount."})
        idempotency_key = str(request.data.get("idempotency_key", "")).strip()
        if not idempotency_key:
            raise ValidationError({"idempotency_key": "An idempotency key is required."})
        with transaction.atomic():
            existing = Refund.objects.filter(idempotency_key=idempotency_key[:180]).first()
            if existing:
                if existing.requested_by_id != request.user.pk:
                    raise ValidationError({"idempotency_key": "This key belongs to another refund."})
                refund = existing
            else:
                refund = Refund.objects.create(
                    original_transaction=payment,
                    amount=amount,
                    currency=payment.currency,
                    status=Refund.Status.REQUESTED,
                    idempotency_key=idempotency_key[:180],
                    requested_by=request.user,
                )
                audit(
                    entity_type="refund",
                    entity_id=refund.pk,
                    event_type="REFUND_REQUESTED",
                    actor=request.user,
                    correlation_id=idempotency_key,
                )
        return Response({
            "id": refund.pk,
            "transaction": refund.original_transaction_id,
            "amount": money(refund.amount),
            "currency": refund.currency,
            "status": refund.status,
        }, status=201)


class PaymentWebhookView(APIView):
    permission_classes = ()

    def post(self, request):
        provider = get_payment_provider()
        body = request.body
        signature = request.headers.get("X-Brandora-Signature", "")
        if not provider.verify_webhook(body, signature):
            return Response({"detail": "Invalid webhook signature."}, status=401)
        try:
            payload = json.loads(body.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise ValidationError({"detail": "Invalid JSON webhook."})
        reference = payload.get("provider_reference")
        status = payload.get("status")
        if not reference or status not in {
            PaymentTransaction.Status.SUCCEEDED,
            PaymentTransaction.Status.FAILED,
            PaymentTransaction.Status.CANCELLED,
        }:
            raise ValidationError({"detail": "Invalid provider webhook."})
        payment = PaymentTransaction.objects.select_related(
            "agreement",
        ).filter(provider_transaction_reference=reference).first()
        if payment is None:
            return Response({"detail": "Payment not found."}, status=404)
        with transaction.atomic():
            try:
                update_payment_status(
                    payment=payment,
                    next_status=status,
                    failure_reason=str(payload.get("failure_reason", "")),
                    provider_reference=reference,
                )
            except ValueError:
                pass
        return Response({"status": payment.status})
