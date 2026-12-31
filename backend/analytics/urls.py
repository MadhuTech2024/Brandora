from django.urls import path

from .views import (
    AdminAnalyticsView,
    CampaignAnalyticsView,
    CreatorCollaborationsAnalyticsView,
    CreatorEarningsAnalyticsView,
    CreatorOverviewAnalyticsView,
    CreatorReviewsAnalyticsView,
    OrganizationApplicationsAnalyticsView,
    OrganizationCampaignsAnalyticsView,
    OrganizationOverviewAnalyticsView,
    OrganizationSpendingAnalyticsView,
)

urlpatterns = [
    path("creator/overview/", CreatorOverviewAnalyticsView.as_view()),
    path("creator/earnings/", CreatorEarningsAnalyticsView.as_view()),
    path("creator/collaborations/", CreatorCollaborationsAnalyticsView.as_view()),
    path("creator/reviews/", CreatorReviewsAnalyticsView.as_view()),
    path("organization/overview/", OrganizationOverviewAnalyticsView.as_view()),
    path("organization/campaigns/", OrganizationCampaignsAnalyticsView.as_view()),
    path("organization/applications/", OrganizationApplicationsAnalyticsView.as_view()),
    path("organization/spending/", OrganizationSpendingAnalyticsView.as_view()),
    path("campaigns/<int:campaign_id>/", CampaignAnalyticsView.as_view()),
    path("admin/overview/", AdminAnalyticsView.as_view()),
]
