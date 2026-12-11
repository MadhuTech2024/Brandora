from rest_framework import serializers

from .models import Campaign


class CampaignSerializer(serializers.ModelSerializer):
    collaboration_count = serializers.SerializerMethodField()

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
            "deliverable_requirements",
            "guidelines",
            "status",
            "collaboration_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "collaboration_count", "created_at", "updated_at")

    def get_collaboration_count(self, obj):
        return obj.collaborations.count()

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
        platforms = attrs.get("platforms", getattr(self.instance, "platforms", []))
        if not platforms:
            raise serializers.ValidationError(
                {"platforms": "Select at least one platform."}
            )
        return attrs
