from django.urls import path

from .views import (
    ReviewDetailView,
    ReviewEligibilityView,
    ReviewProfileView,
    ReviewReceivedView,
    ReviewSubmitView,
    ReviewSubmittedView,
)

urlpatterns = [
    path("", ReviewSubmitView.as_view(), name="review-submit"),
    path("eligibility/", ReviewEligibilityView.as_view(), name="review-eligibility"),
    path("me/received/", ReviewReceivedView.as_view(), name="review-received"),
    path("me/submitted/", ReviewSubmittedView.as_view(), name="review-submitted"),
    path(
        "profiles/<int:profile_id>/",
        ReviewProfileView.as_view(),
        name="review-profile",
    ),
    path("<int:review_id>/", ReviewDetailView.as_view(), name="review-detail"),
]
