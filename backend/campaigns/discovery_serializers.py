from rest_framework import serializers
from django.utils import timezone

from advertisers.models import AdvertiserProfile
from connections.models import Connection

from .models import Campaign


class CampaignDiscoverySerializer(serializers.ModelSerializer):
    advertiser_name = serializers.SerializerMethodField()
    advertiser_logo = serializers.SerializerMethodField()
    advertiser_location = serializers.SerializerMethodField()
    connection_status = serializers.SerializerMethodField()
    applications_open = serializers.SerializerMethodField()
    product_images = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = (
            "id",
            "title",
            "description",
            "objective",
            "category",
            "target_audience",
            "platforms",
            "budget",
            "start_date",
            "end_date",
            "max_creators",
            "deliverable_requirements",
            "status",
            "advertiser_id",
            "advertiser_name",
            "advertiser_logo",
            "advertiser_location",
            "connection_status",
            "applications_open",
            "product_images",
        )
        read_only_fields = fields

    def get_advertiser_name(self, campaign):
        if self._advertiser_profile_is_public(campaign):
            return campaign.advertiser.advertiser_profile.business_name
        return "Advertiser"

    def _advertiser_profile_is_public(self, campaign):
        profile = getattr(campaign.advertiser, "advertiser_profile", None)
        return bool(
            profile
            and profile.visibility == AdvertiserProfile.Visibility.PUBLIC
        )

    def get_advertiser_logo(self, campaign):
        if not self._advertiser_profile_is_public(campaign):
            return ""
        return campaign.advertiser.advertiser_profile.logo_url

    def get_advertiser_location(self, campaign):
        if not self._advertiser_profile_is_public(campaign):
            return ""
        return campaign.advertiser.advertiser_profile.location

    def get_connection_status(self, campaign):
        return self.context.get("connection_statuses", {}).get(
            campaign.advertiser_id,
            {"id": None, "status": None, "connected": False, "direction": None},
        )

    def get_applications_open(self, campaign):
        return (
            campaign.status == Campaign.Status.PUBLISHED
            and campaign.end_date >= timezone.localdate()
        )

    def get_product_images(self, campaign):
        request = self.context.get("request")
        return [
            (
                request.build_absolute_uri(
                    f"/api/campaigns/discover/{campaign.pk}/product-images/{item.pk}/"
                )
                if request
                else f"/api/campaigns/discover/{campaign.pk}/product-images/{item.pk}/"
            )
            for item in campaign.product_images.all()
        ]


def build_connection_statuses(request, advertiser_ids):
    if not request.user.is_authenticated:
        return {}
    connections = Connection.objects.filter(
        requester_id=request.user.pk,
        recipient_id__in=advertiser_ids,
    ) | Connection.objects.filter(
        recipient_id=request.user.pk,
        requester_id__in=advertiser_ids,
    )
    statuses = {}
    for connection in connections.order_by("-created_at", "-pk"):
        advertiser_id = (
            connection.recipient_id
            if connection.requester_id == request.user.pk
            else connection.requester_id
        )
        if advertiser_id in statuses:
            continue
        statuses[advertiser_id] = {
            "id": connection.pk,
            "status": connection.status,
            "connected": connection.status == Connection.Status.ACCEPTED,
            "direction": (
                "OUTGOING"
                if connection.requester_id == request.user.pk
                else "INCOMING"
            ),
        }
    return statuses
