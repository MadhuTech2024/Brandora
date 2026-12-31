from django.urls import path

from .views import (
    CreatorEarningDetailView,
    CreatorEarningsListView,
    CreatorEarningsSummaryView,
    OrganizationPaymentDetailView,
    OrganizationPaymentListView,
    PaymentInitiateView,
    PaymentRefundView,
    PaymentWebhookView,
    PayoutDetailView,
    PayoutRequestView,
    PayoutListView,
)

urlpatterns = [
    path("earnings/summary/", CreatorEarningsSummaryView.as_view(), name="earnings-summary"),
    path("earnings/", CreatorEarningsListView.as_view(), name="earnings-list"),
    path("earnings/<int:earning_id>/", CreatorEarningDetailView.as_view(), name="earning-detail"),
    path("organization/", OrganizationPaymentListView.as_view(), name="organization-payments"),
    path("organization/<int:transaction_id>/", OrganizationPaymentDetailView.as_view(), name="organization-payment-detail"),
    path("organization/initiate/", PaymentInitiateView.as_view(), name="payment-initiate"),
    path("payouts/", PayoutListView.as_view(), name="payout-list"),
    path("payouts/request/", PayoutRequestView.as_view(), name="payout-request"),
    path("payouts/<int:payout_id>/", PayoutDetailView.as_view(), name="payout-detail"),
    path("refunds/", PaymentRefundView.as_view(), name="refund-list-create"),
    path("webhooks/payment/", PaymentWebhookView.as_view(), name="payment-webhook"),
]
