from django.contrib.auth.models import User
from rest_framework import serializers

from accounts.models import UserProfile
from campaigns.models import Campaign
from .models import CollaborationRequest, Deliverable, PortfolioItem, SavedCreator


class CreatorSummarySerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(source="profile.creator_display_name")
    category = serializers.SerializerMethodField()
    location = serializers.CharField(source="profile.location")
    platforms = serializers.JSONField(source="profile.platforms")
    audience_size = serializers.IntegerField(source="profile.audience_size")
    starting_price = serializers.DecimalField(
        source="profile.starting_price",
        max_digits=10,
        decimal_places=2,
    )
    image_url = serializers.URLField(source="profile.image_url")

    class Meta:
        model = User
        fields = (
            "id",
            "display_name",
            "category",
            "location",
            "platforms",
            "audience_size",
            "starting_price",
            "image_url",
        )

    def get_category(self, obj):
        categories = obj.profile.categories
        return categories[0] if categories else ""


class SavedCreatorSerializer(serializers.ModelSerializer):
    creator = CreatorSummarySerializer(read_only=True)
    creator_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(profile__role=UserProfile.Role.CREATOR),
        source="creator",
        write_only=True,
    )

    class Meta:
        model = SavedCreator
        fields = ("id", "creator", "creator_id", "created_at")
        read_only_fields = ("id", "created_at")


class CollaborationRequestSerializer(serializers.ModelSerializer):
    creator = CreatorSummarySerializer(read_only=True)
    creator_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(profile__role=UserProfile.Role.CREATOR),
        source="creator",
        write_only=True,
    )
    campaign_id = serializers.PrimaryKeyRelatedField(
        queryset=Campaign.objects.none(),
        source="campaign",
        write_only=True,
    )
    campaign_title = serializers.CharField(source="campaign.title", read_only=True)

    class Meta:
        model = CollaborationRequest
        validators = []
        fields = (
            "id",
            "creator",
            "creator_id",
            "campaign_id",
            "campaign_title",
            "proposed_deliverables",
            "message",
            "budget",
            "status",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "status", "created_at", "updated_at")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            self.fields["campaign_id"].queryset = Campaign.objects.filter(
                advertiser=request.user
            )

    def validate_budget(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Budget cannot be negative.")
        return value

    def validate(self, attrs):
        creator = attrs.get("creator")
        campaign = attrs.get("campaign")
        if creator and campaign and CollaborationRequest.objects.filter(
            creator=creator,
            campaign=campaign,
        ).exclude(
            status__in=(
                CollaborationRequest.Status.REJECTED,
                CollaborationRequest.Status.COMPLETED,
            )
        ).exists():
            raise serializers.ValidationError(
                {
                    "creator_id": (
                        "An active collaboration request already exists for this "
                        "creator and campaign."
                    )
                }
            )
        return attrs


class DeliverableSerializer(serializers.ModelSerializer):
    campaign_title = serializers.CharField(
        source="collaboration.campaign.title",
        read_only=True,
    )
    creator_name = serializers.CharField(
        source="collaboration.creator.profile.creator_display_name",
        read_only=True,
    )

    class Meta:
        model = Deliverable
        fields = (
            "id",
            "title",
            "deliverable_type",
            "content_url",
            "notes",
            "status",
            "review_notes",
            "submitted_at",
            "reviewed_at",
            "resubmitted_at",
            "campaign_title",
            "creator_name",
        )
        read_only_fields = (
            "id",
            "status",
            "review_notes",
            "submitted_at",
            "reviewed_at",
            "resubmitted_at",
            "campaign_title",
            "creator_name",
        )


class CreatorCollaborationSerializer(serializers.ModelSerializer):
    advertiser_name = serializers.CharField(
        source="advertiser.advertiser_profile.business_name",
        read_only=True,
    )
    campaign_title = serializers.CharField(source="campaign.title", read_only=True)
    campaign_description = serializers.CharField(
        source="campaign.description",
        read_only=True,
    )
    campaign_objective = serializers.CharField(
        source="campaign.objective",
        read_only=True,
    )
    campaign_platforms = serializers.JSONField(
        source="campaign.platforms",
        read_only=True,
    )
    campaign_end_date = serializers.DateField(
        source="campaign.end_date",
        read_only=True,
    )

    class Meta:
        model = CollaborationRequest
        fields = (
            "id",
            "advertiser_name",
            "campaign_title",
            "campaign_description",
            "campaign_objective",
            "campaign_platforms",
            "campaign_end_date",
            "proposed_deliverables",
            "message",
            "budget",
            "status",
            "created_at",
            "responded_at",
            "updated_at",
        )
        read_only_fields = fields


class CreatorDeliverableSerializer(serializers.ModelSerializer):
    campaign_title = serializers.CharField(
        source="collaboration.campaign.title",
        read_only=True,
    )

    class Meta:
        model = Deliverable
        fields = (
            "id",
            "title",
            "deliverable_type",
            "content_url",
            "notes",
            "status",
            "review_notes",
            "submitted_at",
            "reviewed_at",
            "resubmitted_at",
            "campaign_title",
        )
        read_only_fields = (
            "id",
            "status",
            "review_notes",
            "submitted_at",
            "reviewed_at",
            "resubmitted_at",
            "campaign_title",
        )

    def validate(self, attrs):
        if "status" in self.initial_data:
            raise serializers.ValidationError(
                {"status": "Deliverable status is managed by the workflow."}
            )
        return attrs

    def validate_content_url(self, value):
        if not value.startswith(("https://", "http://")):
            raise serializers.ValidationError("Use a valid HTTP or HTTPS URL.")
        return value


class PortfolioItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PortfolioItem
        fields = (
            "id",
            "title",
            "description",
            "category",
            "platform",
            "external_url",
            "image_url",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_title(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter a portfolio title.")
        return value.strip()
