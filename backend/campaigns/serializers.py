from django.db.models import Count, Q
from rest_framework import serializers

from .lifecycle import CAMPAIGN_TRANSITIONS, CREATABLE_CAMPAIGN_STATUSES
from .models import Campaign


class CampaignSerializer(serializers.ModelSerializer):
    collaboration_count = serializers.SerializerMethodField()
    active_creator_count = serializers.SerializerMethodField()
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
            "guidelines",
            "status",
            "is_published",
            "is_moderation_restricted",
            "collaboration_count",
            "active_creator_count",
            "product_images",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "is_published",
            "is_moderation_restricted",
            "collaboration_count",
            "active_creator_count",
            "product_images",
            "created_at",
            "updated_at",
        )

    def get_collaboration_count(self, obj):
        return obj.collaborations.count()

    def get_active_creator_count(self, obj):
        annotated_count = getattr(obj, "active_creator_count_annotation", None)
        if annotated_count is not None:
            return annotated_count

        from collaborations.models import CollaborationRequest

        return obj.collaborations.exclude(
            status__in=(
                CollaborationRequest.Status.REJECTED,
                CollaborationRequest.Status.COMPLETED,
            )
        ).count()

    def get_product_images(self, obj):
        request = self.context.get("request")
        return [
            {
                "id": item.pk,
                "url": (
                    request.build_absolute_uri(
                        f"/api/campaigns/{obj.pk}/product_images/{item.pk}/"
                    )
                    if request
                    else f"/api/campaigns/{obj.pk}/product_images/{item.pk}/"
                ),
            }
            for item in obj.product_images.all()
        ]

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date must be on or after the start date."}
            )
        budget = attrs.get("budget", getattr(self.instance, "budget", None))
        if budget is not None and budget < 0:
            raise serializers.ValidationError({"budget": "Budget cannot be negative."})
        max_creators = attrs.get(
            "max_creators",
            getattr(self.instance, "max_creators", None),
        )
        if max_creators is not None and max_creators < 1:
            raise serializers.ValidationError(
                {"max_creators": "Maximum creators must be at least one."}
            )
        platforms = attrs.get("platforms", getattr(self.instance, "platforms", []))
        if not platforms:
            raise serializers.ValidationError(
                {"platforms": "Select at least one platform."}
            )
        return attrs

    def validate_status(self, value):
        if self.instance is None:
            if value not in CREATABLE_CAMPAIGN_STATUSES:
                raise serializers.ValidationError(
                    "Campaigns must be created as draft or published."
                )
            return value

        current_status = self.instance.status
        if value == current_status:
            return value
        if value not in CAMPAIGN_TRANSITIONS.get(current_status, set()):
            raise serializers.ValidationError(
                f"Campaigns cannot transition from {current_status} to {value}."
            )
        return value
