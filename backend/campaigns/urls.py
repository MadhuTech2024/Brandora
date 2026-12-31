from rest_framework.routers import DefaultRouter
from django.urls import path

from .application_views import (
    AcceptCampaignApplicationView,
    CreatorCampaignApplicationDetailView,
    CreatorCampaignApplicationListView,
    ManagedCampaignApplicationDetailView,
    ManagedCampaignApplicationListView,
    RejectCampaignApplicationView,
    SubmitCampaignApplicationView,
    WithdrawCampaignApplicationView,
)
from .discovery import (
    CampaignDiscoveryDetailView,
    CampaignDiscoveryListView,
    CampaignProductImageView,
)
from .views import CampaignViewSet

router = DefaultRouter()
router.register("", CampaignViewSet, basename="campaign")

urlpatterns = [
    path("discover/", CampaignDiscoveryListView.as_view(), name="campaign-discovery"),
    path("my-applications/", CreatorCampaignApplicationListView.as_view(), name="my-campaign-applications"),
    path("my-applications/<int:pk>/", CreatorCampaignApplicationDetailView.as_view(), name="my-campaign-application-detail"),
    path(
        "my-applications/<int:application_id>/withdraw/",
        WithdrawCampaignApplicationView.as_view(),
        name="withdraw-campaign-application",
    ),
    path("managed-applications/", ManagedCampaignApplicationListView.as_view(), name="managed-campaign-applications"),
    path(
        "managed-applications/<int:application_id>/",
        ManagedCampaignApplicationDetailView.as_view(),
        name="managed-campaign-application-detail",
    ),
    path(
        "managed-applications/<int:application_id>/accept/",
        AcceptCampaignApplicationView.as_view(),
        name="accept-campaign-application",
    ),
    path(
        "managed-applications/<int:application_id>/reject/",
        RejectCampaignApplicationView.as_view(),
        name="reject-campaign-application",
    ),
    path(
        "<int:campaign_id>/applications/",
        SubmitCampaignApplicationView.as_view(),
        name="submit-campaign-application",
    ),
    path(
        "discover/<int:campaign_id>/",
        CampaignDiscoveryDetailView.as_view(),
        name="campaign-discovery-detail",
    ),
    path(
        "discover/<int:campaign_id>/product-images/<int:media_id>/",
        CampaignProductImageView.as_view(),
        name="campaign-discovery-product-image",
    ),
]
urlpatterns += router.urls
