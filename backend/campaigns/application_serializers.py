from rest_framework import serializers

from collaborations.models import PortfolioItem
from .models import CampaignApplication, CampaignApplicationHistory


class CampaignApplicationSubmissionSerializer(serializers.Serializer):
    proposal_message = serializers.CharField(max_length=5000, trim_whitespace=True)
    proposed_compensation = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=0,
        required=False,
        allow_null=True,
    )
    portfolio_item_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=PortfolioItem.objects.none(),
        required=False,
        write_only=True,
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            portfolio_queryset = PortfolioItem.objects.filter(
                creator=request.user,
                is_published=True,
                is_private=False,
            )
            self.fields["portfolio_item_ids"].child_relation.queryset = (
                portfolio_queryset
            )

    def validate_proposal_message(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter a proposal message.")
        return value.strip()


class CampaignApplicationHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CampaignApplicationHistory
        fields = ("previous_status", "new_status", "reason", "created_at")
        read_only_fields = fields


class CampaignApplicationSerializer(serializers.ModelSerializer):
    campaign_id = serializers.IntegerField(read_only=True)
    campaign_title = serializers.CharField(source="campaign.title", read_only=True)
    campaign_status = serializers.CharField(source="campaign.status", read_only=True)
    advertiser_name = serializers.SerializerMethodField()
    creator_name = serializers.SerializerMethodField()
    resulting_collaboration_id = serializers.IntegerField(
        read_only=True,
        allow_null=True,
    )
    portfolio_references = serializers.SerializerMethodField()
    history = CampaignApplicationHistorySerializer(many=True, read_only=True)
    max_creators = serializers.IntegerField(source="campaign.max_creators", read_only=True)
    active_creator_count = serializers.SerializerMethodField()
    remaining_slots = serializers.SerializerMethodField()

    class Meta:
        model = CampaignApplication
        fields = (
            "id",
            "campaign_id",
            "campaign_title",
            "campaign_status",
            "advertiser_name",
            "creator_name",
            "proposal_message",
            "proposed_compensation",
            "portfolio_references",
            "status",
            "decision_reason",
            "resulting_collaboration_id",
            "max_creators",
            "active_creator_count",
            "remaining_slots",
            "created_at",
            "updated_at",
            "decided_at",
            "withdrawn_at",
            "history",
        )
        read_only_fields = fields

    def get_advertiser_name(self, application):
        profile = getattr(application.campaign.advertiser, "advertiser_profile", None)
        if not profile or profile.visibility != "PUBLIC":
            return "Advertiser"
        return profile.business_name or "Advertiser"

    def get_creator_name(self, application):
        profile = getattr(application.creator, "profile", None)
        if not profile or profile.visibility != "PUBLIC":
            return "Private creator"
        return profile.creator_display_name or "Creator"

    def get_portfolio_references(self, application):
        return [
            {
                "id": item.pk,
                "title": item.title,
                "description": item.description,
                "category": item.category,
                "platform": item.platform,
                "external_url": item.external_url,
                "image_url": item.image_url,
            }
            for item in application.portfolio_items.all()
            if item.is_published and not item.is_private
        ]

    def _active_count(self, application):
        cached_counts = self.context.setdefault("_active_commitment_counts", {})
        campaign_id = application.campaign_id
        if campaign_id not in cached_counts:
            from .application_services import active_commitment_count

            cached_counts[campaign_id] = active_commitment_count(application.campaign)
        return cached_counts[campaign_id]

    def get_active_creator_count(self, application):
        return self._active_count(application)

    def get_remaining_slots(self, application):
        maximum = application.campaign.max_creators
        if maximum is None:
            return None
        return max(0, maximum - self._active_count(application))


class CampaignApplicationRejectionSerializer(serializers.Serializer):
    reason = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
