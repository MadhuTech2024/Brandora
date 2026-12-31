from django.db.models import Avg, Count
from rest_framework import serializers

from .models import Review


class ReviewCreateSerializer(serializers.Serializer):
    collaboration = serializers.IntegerField(min_value=1)
    rating = serializers.IntegerField(min_value=1, max_value=5)
    feedback = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=1000,
    )
    dimensions = serializers.DictField(
        child=serializers.IntegerField(min_value=1, max_value=5),
        required=False,
        default=dict,
    )

    def validate_dimensions(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Dimensions must be an object.")
        return value


class ReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.SerializerMethodField()
    review_direction = serializers.SerializerMethodField()
    dimensions = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = (
            "id",
            "collaboration",
            "reviewer",
            "reviewee",
            "reviewer_role",
            "review_direction",
            "rating",
            "feedback",
            "dimensions",
            "reviewer_name",
            "moderation_status",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_reviewer_name(self, obj):
        if obj.reviewer_role == Review.ReviewerRole.CREATOR:
            return getattr(
                getattr(obj.reviewer, "profile", None),
                "creator_display_name",
                "",
            ) or "Creator"
        profile = getattr(obj.reviewer, "advertiser_profile", None)
        if profile and profile.business_name:
            return profile.business_name
        return getattr(
            getattr(obj.reviewer, "profile", None),
            "organization_name",
            "",
        ) or "Organization"

    def get_review_direction(self, obj):
        if obj.reviewer_role == Review.ReviewerRole.CREATOR:
            return "CREATOR_TO_ORGANIZATION"
        return "ORGANIZATION_TO_CREATOR"

    def get_dimensions(self, obj):
        names = (
            "communication",
            "creativity",
            "content_quality",
            "reliability",
            "professionalism",
            "payment_experience",
            "brief_clarity",
        )
        return {
            name: getattr(obj, name)
            for name in names
            if getattr(obj, name) is not None
        }


class PublicReviewSerializer(ReviewSerializer):
    class Meta(ReviewSerializer.Meta):
        fields = (
            "id",
            "reviewer_name",
            "review_direction",
            "rating",
            "feedback",
            "dimensions",
            "created_at",
        )
        read_only_fields = fields


class ReputationSummarySerializer(serializers.Serializer):
    average_rating = serializers.DecimalField(
        max_digits=3,
        decimal_places=2,
        allow_null=True,
    )
    review_count = serializers.IntegerField()
    rating_distribution = serializers.DictField(child=serializers.IntegerField())
    dimensions = serializers.DictField(child=serializers.FloatField())
    recent_reviews = PublicReviewSerializer(many=True)


def build_reputation_summary(profile_user, recent_limit=5):
    published = Review.objects.filter(
        reviewee=profile_user,
        moderation_status=Review.ModerationStatus.PUBLISHED,
    )
    aggregate = published.aggregate(
        average_rating=Avg("rating"),
        review_count=Count("pk"),
    )
    distribution = {
        str(stars): published.filter(rating=stars).count()
        for stars in range(1, 6)
    }
    dimension_names = (
        "communication",
        "creativity",
        "content_quality",
        "reliability",
        "professionalism",
        "payment_experience",
        "brief_clarity",
    )
    dimensions = {}
    for name in dimension_names:
        value = published.exclude(**{f"{name}__isnull": True}).aggregate(
            average=Avg(name)
        )["average"]
        if value is not None:
            dimensions[name] = round(float(value), 2)
    recent = published.select_related(
        "reviewer",
        "reviewer__profile",
        "reviewer__advertiser_profile",
    )[:recent_limit]
    return {
        "average_rating": (
            round(float(aggregate["average_rating"]), 2)
            if aggregate["average_rating"] is not None
            else None
        ),
        "review_count": aggregate["review_count"],
        "rating_distribution": distribution,
        "dimensions": dimensions,
        "recent_reviews": PublicReviewSerializer(recent, many=True).data,
    }
