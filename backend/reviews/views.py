from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from accounts.models import UserProfile
from collaborations.models import CollaborationRequest
from connections.privacy import can_view_profile
from notifications.models import ApplicationNotification
from notifications.services import create_notification

from .models import Review
from .serializers import (
    ReviewCreateSerializer,
    PublicReviewSerializer,
    ReviewSerializer,
    build_reputation_summary,
)


CREATOR_DIMENSIONS = {
    "communication",
    "payment_experience",
    "brief_clarity",
    "professionalism",
}
ADVERTISER_DIMENSIONS = {
    "content_quality",
    "creativity",
    "communication",
    "reliability",
    "professionalism",
}


class ReviewPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "limit"
    max_page_size = 100


def validate_dimensions(reviewer_role, dimensions):
    allowed = (
        CREATOR_DIMENSIONS
        if reviewer_role == Review.ReviewerRole.CREATOR
        else ADVERTISER_DIMENSIONS
    )
    unknown = set(dimensions) - allowed
    if unknown:
        raise ValidationError(
            {"dimensions": "These dimensions are not valid for this reviewer role."}
        )


class ReviewSubmissionThrottle(SimpleRateThrottle):
    scope = "review_submission"
    rate = "10/hour"

    def get_cache_key(self, request, view):
        if not request.user.is_authenticated:
            return None
        return self.cache_format % {
            "scope": self.scope,
            "ident": request.user.pk,
        }


class ReviewSubmitView(APIView):
    permission_classes = (IsAuthenticated,)
    throttle_classes = (ReviewSubmissionThrottle,)

    def post(self, request):
        serializer = ReviewCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        collaboration_id = serializer.validated_data["collaboration"]

        try:
            with transaction.atomic():
                collaboration = (
                    CollaborationRequest.objects.select_for_update()
                    .select_related("advertiser", "creator")
                    .get(pk=collaboration_id)
                )

                profile = getattr(request.user, "profile", None)
                role = getattr(profile, "role", None)
                if role == UserProfile.Role.CREATOR:
                    if collaboration.creator_id != request.user.pk:
                        raise ValidationError(
                            {"detail": "You are not a participant in this collaboration."}
                        )
                    reviewer_role = Review.ReviewerRole.CREATOR
                    reviewee = collaboration.advertiser
                elif role == UserProfile.Role.ADVERTISER:
                    if collaboration.advertiser_id != request.user.pk:
                        raise ValidationError(
                            {"detail": "You are not a participant in this collaboration."}
                        )
                    reviewer_role = Review.ReviewerRole.ADVERTISER
                    reviewee = collaboration.creator
                else:
                    raise ValidationError(
                        {"detail": "Only creators and organizations can submit reviews."}
                    )

                if (
                    collaboration.status
                    != CollaborationRequest.Status.COMPLETED
                ):
                    raise ValidationError(
                        {
                            "collaboration": (
                                "The collaboration must be completed before a review "
                                "can be submitted."
                            )
                        }
                    )

                validate_dimensions(
                    reviewer_role,
                    serializer.validated_data["dimensions"],
                )

                if Review.objects.filter(
                    collaboration=collaboration,
                    reviewer=request.user,
                ).exists():
                    raise ValidationError(
                        {"detail": "A review has already been submitted for this collaboration."}
                    )

                values = {
                    "collaboration": collaboration,
                    "reviewer": request.user,
                    "reviewee": reviewee,
                    "reviewer_role": reviewer_role,
                    "rating": serializer.validated_data["rating"],
                    "feedback": serializer.validated_data.get("feedback", "").strip(),
                }
                values.update(serializer.validated_data["dimensions"])
                review = Review.objects.create(**values)

                submitted_count = Review.objects.filter(
                    collaboration=collaboration
                ).count()
                if submitted_count >= 2:
                    published_reviews = list(
                        Review.objects.select_for_update().filter(
                            collaboration=collaboration,
                            moderation_status=Review.ModerationStatus.PENDING,
                        )
                    )
                    if len(published_reviews) == 2:
                        Review.objects.filter(
                            pk__in=[item.pk for item in published_reviews],
                        ).update(
                            moderation_status=Review.ModerationStatus.PUBLISHED
                        )
                    for published in published_reviews:
                        create_notification(
                            recipient_id=published.reviewee_id,
                            actor=published.reviewer,
                            event_type=(
                                ApplicationNotification.EventType.REVIEW_PUBLISHED
                            ),
                            event_key=(
                                f"review:{collaboration.pk}:"
                                f"published:{published.reviewee_id}"
                            ),
                            title="A collaboration review was published",
                            description=(
                                "A review from your completed collaboration is now "
                                "available on your profile."
                            ),
                            related_entity_type=(
                                ApplicationNotification.RelatedEntityType.REVIEW
                            ),
                            related_entity_id=published.pk,
                        )
        except IntegrityError as exc:
            database_error = exc.__cause__
            constraint_name = getattr(
                getattr(database_error, "diag", None),
                "constraint_name",
                None,
            )
            sqlite_duplicate = (
                "UNIQUE constraint failed: "
                "reviews_review.collaboration_id, reviews_review.reviewer_id"
            )
            if (
                constraint_name != "unique_reviewer_per_collaboration"
                and sqlite_duplicate not in str(database_error)
            ):
                raise
            raise ValidationError(
                {"detail": "A review has already been submitted for this collaboration."}
            ) from exc

        review.refresh_from_db()
        return Response(
            {
                "review": ReviewSerializer(review).data,
                "visibility": (
                    "published"
                    if review.moderation_status == Review.ModerationStatus.PUBLISHED
                    else "pending"
                ),
            },
            status=201,
        )


class ReviewEligibilityView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        profile = getattr(request.user, "profile", None)
        role = getattr(profile, "role", None)
        if role == UserProfile.Role.CREATOR:
            eligible = CollaborationRequest.objects.filter(
                creator=request.user,
                status=CollaborationRequest.Status.COMPLETED,
            ).exclude(reviews__reviewer=request.user)
        elif role == UserProfile.Role.ADVERTISER:
            eligible = CollaborationRequest.objects.filter(
                advertiser=request.user,
                status=CollaborationRequest.Status.COMPLETED,
            ).exclude(reviews__reviewer=request.user)
        else:
            eligible = CollaborationRequest.objects.none()

        eligible = eligible.select_related(
            "advertiser",
            "advertiser__advertiser_profile",
            "creator",
            "creator__profile",
            "campaign",
        ).distinct().order_by("-updated_at")

        return Response(
            {
                "count": eligible.count(),
                "results": [
                    {
                        "collaboration": item.pk,
                        "campaign_title": item.campaign.title,
                        "other_party_name": (
                            item.advertiser.advertiser_profile.business_name
                            if role
                            == UserProfile.Role.CREATOR
                            else item.creator.profile.creator_display_name
                        ),
                        "completed_at": item.updated_at,
                    }
                    for item in eligible
                ],
            }
        )


class ReviewProfileView(APIView):
    permission_classes = (AllowAny,)

    def get(self, request, profile_id):
        profile_user = (
            User.objects.select_related(
                "profile",
                "advertiser_profile",
            )
            .filter(pk=profile_id)
            .first()
        )
        if profile_user is None:
            return Response(
                {"detail": "Profile not found."},
                status=404,
            )
        if not can_view_profile(request.user, profile_user):
            return Response(
                {"detail": "Profile reviews are not available."},
                status=404,
            )

        published = (
            Review.objects.filter(
                reviewee=profile_user,
                moderation_status=Review.ModerationStatus.PUBLISHED,
            )
            .select_related(
                "reviewer",
                "reviewer__profile",
                "reviewer__advertiser_profile",
            )
        )
        rating_filter = request.query_params.get("rating")
        if rating_filter:
            if not rating_filter.isdecimal() or int(rating_filter) not in range(1, 6):
                raise ValidationError({"rating": "Choose a rating from 1 to 5."})
            published = published.filter(rating=int(rating_filter))
        paginator = ReviewPagination()
        page = paginator.paginate_queryset(published, request, view=self)
        reputation = build_reputation_summary(profile_user)
        return Response(
            {
                "reputation": reputation,
                "results": PublicReviewSerializer(
                    page if page is not None else published,
                    many=True,
                ).data,
                "count": published.count(),
                "next": paginator.get_next_link(),
                "previous": paginator.get_previous_link(),
            }
        )


class ReviewSubmittedView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        queryset = Review.objects.filter(reviewer=request.user).select_related(
            "collaboration",
            "reviewee",
            "reviewee__profile",
            "reviewee__advertiser_profile",
        )
        paginator = ReviewPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(
            ReviewSerializer(page or queryset, many=True).data
        )


class ReviewReceivedView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        queryset = Review.objects.filter(
            reviewee=request.user,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        if getattr(request.user, "profile", None):
            queryset = queryset.select_related(
                "collaboration",
                "reviewer",
                "reviewer__profile",
                "reviewer__advertiser_profile",
            )
        paginator = ReviewPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(
            ReviewSerializer(page or queryset, many=True).data
        )


class ReviewDetailView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, review_id):
        review = (
            Review.objects.select_related(
                "reviewer",
                "reviewee",
                "collaboration",
            )
            .filter(
                pk=review_id,
            )
            .first()
        )
        if review is None:
            return Response({"detail": "Review not found."}, status=404)
        if review.reviewer_id == request.user.pk:
            return Response(ReviewSerializer(review).data)
        if review.moderation_status != Review.ModerationStatus.PUBLISHED:
            return Response({"detail": "Review not found."}, status=404)
        if not can_view_profile(request.user, review.reviewee):
            if request.user.pk != review.reviewee_id:
                return Response({"detail": "Review not found."}, status=404)
        return Response(PublicReviewSerializer(review).data)
