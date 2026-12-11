from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet

from advertisers.permissions import IsAdvertiser
from .models import CollaborationRequest, Deliverable, PortfolioItem, SavedCreator
from .serializers import (
    CollaborationRequestSerializer,
    CreatorSummarySerializer,
    DeliverableSerializer,
    CreatorCollaborationSerializer,
    CreatorDeliverableSerializer,
    PortfolioItemSerializer,
    SavedCreatorSerializer,
)
from .lifecycle import (
    COLLABORATION_TRANSITIONS,
    DELIVERABLE_TRANSITIONS,
    sync_collaboration_status,
)


class IsCreatorPermission(IsAdvertiser):
    message = "Creator access is required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "profile", None)
            and request.user.profile.role == "CREATOR"
        )


class CreatorDirectoryViewSet(ReadOnlyModelViewSet):
    serializer_class = CreatorSummarySerializer
    permission_classes = [IsAuthenticated, IsAdvertiser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = (
        "profile__creator_display_name",
        "profile__categories",
        "profile__location",
    )
    ordering_fields = ("profile__audience_size", "profile__starting_price")
    ordering = ("profile__creator_display_name", "id")
    http_method_names = ("get", "head", "options")

    def get_queryset(self):
        from accounts.models import UserProfile
        from django.contrib.auth.models import User

        return User.objects.filter(
            profile__role=UserProfile.Role.CREATOR
        ).select_related("profile")

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        category = request.query_params.get("category")
        platform = request.query_params.get("platform")
        if category:
            queryset = queryset.filter(profile__categories__contains=[category])
        if platform:
            queryset = queryset.filter(profile__platforms__contains=[platform])
        queryset = self.filter_queryset(queryset)
        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page or queryset, many=True)
        return self.get_paginated_response(serializer.data) if page is not None else Response(serializer.data)


class SavedCreatorViewSet(ModelViewSet):
    serializer_class = SavedCreatorSerializer
    permission_classes = [IsAuthenticated, IsAdvertiser]
    http_method_names = ("get", "post", "delete", "head", "options")

    def get_queryset(self):
        return SavedCreator.objects.filter(advertiser=self.request.user).select_related(
            "creator",
            "creator__profile",
        )

    def perform_create(self, serializer):
        serializer.save(advertiser=self.request.user)


class CollaborationRequestViewSet(ModelViewSet):
    serializer_class = CollaborationRequestSerializer
    permission_classes = [IsAuthenticated, IsAdvertiser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("created_at", "budget", "status")
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = CollaborationRequest.objects.filter(
            advertiser=self.request.user
        ).select_related("creator", "creator__profile", "campaign")
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save(advertiser=self.request.user)
        except IntegrityError as exc:
            database_error = exc.__cause__
            constraint_name = getattr(
                getattr(database_error, "diag", None),
                "constraint_name",
                None,
            )
            sqlite_duplicate = (
                "UNIQUE constraint failed: "
                "collaborations_collaborationrequest.creator_id, "
                "collaborations_collaborationrequest.campaign_id"
            )
            if (
                constraint_name != "uniq_active_creator_campaign"
                and sqlite_duplicate not in str(database_error)
            ):
                raise
            raise ValidationError(
                {
                    "creator_id": (
                        "An active collaboration request already exists for this "
                        "creator and campaign."
                    )
                }
            ) from exc


class DeliverableViewSet(ModelViewSet):
    serializer_class = DeliverableSerializer
    permission_classes = [IsAuthenticated, IsAdvertiser]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("submitted_at", "status")
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        return Deliverable.objects.filter(
            collaboration__advertiser=self.request.user
        ).select_related(
            "collaboration",
            "collaboration__campaign",
            "collaboration__creator",
            "collaboration__creator__profile",
        )

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Deliverables must be submitted through the creator endpoint."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def review(self, request, pk=None):
        deliverable = self.get_object()
        deliverable = Deliverable.objects.select_for_update().get(pk=deliverable.pk)
        collaboration = CollaborationRequest.objects.select_for_update().get(
            pk=deliverable.collaboration_id
        )
        if collaboration.status not in {
            CollaborationRequest.Status.ACCEPTED,
            CollaborationRequest.Status.IN_PROGRESS,
            CollaborationRequest.Status.SUBMITTED,
            CollaborationRequest.Status.REVISION_REQUESTED,
        }:
            return Response(
                {"detail": "The collaboration is not active for review."},
                status=status.HTTP_409_CONFLICT,
            )
        review_status = request.data.get("status")
        allowed = {
            Deliverable.Status.APPROVED,
            Deliverable.Status.REVISION_REQUESTED,
            Deliverable.Status.REJECTED,
        }
        if not isinstance(review_status, str) or review_status not in allowed:
            return Response(
                {"status": "Choose an allowed review status."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if deliverable.status not in {
            Deliverable.Status.SUBMITTED,
            Deliverable.Status.RESUBMITTED,
        }:
            return Response(
                {"detail": "This deliverable cannot be reviewed in its current state."},
                status=status.HTTP_409_CONFLICT,
            )
        review_notes = request.data.get("review_notes", "")
        if not isinstance(review_notes, str):
            return Response(
                {"review_notes": "Review notes must be text."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not review_notes.strip() and review_status != Deliverable.Status.APPROVED:
            return Response(
                {"review_notes": "Explain the requested revision or rejection."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if review_status not in DELIVERABLE_TRANSITIONS[deliverable.status]:
            return Response(
                {"detail": "This deliverable cannot make that state transition."},
                status=status.HTTP_409_CONFLICT,
            )
        deliverable.status = review_status
        deliverable.review_notes = review_notes
        deliverable.reviewed_at = timezone.now()
        deliverable.save(update_fields=("status", "review_notes", "reviewed_at"))
        sync_collaboration_status(collaboration)
        return Response(self.get_serializer(deliverable).data)


class CreatorCollaborationViewSet(ModelViewSet):
    serializer_class = CreatorCollaborationSerializer
    permission_classes = [IsAuthenticated, IsCreatorPermission]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("created_at", "status")
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = CollaborationRequest.objects.filter(
            creator=self.request.user
        ).select_related(
            "advertiser",
            "advertiser__advertiser_profile",
            "campaign",
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def respond(self, request, pk=None):
        collaboration = self.get_object()
        collaboration = CollaborationRequest.objects.select_for_update().get(
            pk=collaboration.pk
        )
        decision = request.data.get("decision")
        if collaboration.status != CollaborationRequest.Status.PENDING:
            return Response(
                {"detail": "This invitation has already been answered."},
                status=status.HTTP_409_CONFLICT,
            )
        if (
            not isinstance(decision, str)
            or decision
            not in COLLABORATION_TRANSITIONS[CollaborationRequest.Status.PENDING]
        ):
            return Response(
                {"decision": "Choose ACCEPTED or REJECTED."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        collaboration.status = decision
        collaboration.responded_at = timezone.now()
        collaboration.save(update_fields=("status", "responded_at", "updated_at"))
        return Response(self.get_serializer(collaboration).data)


class CreatorDeliverableViewSet(ModelViewSet):
    serializer_class = CreatorDeliverableSerializer
    permission_classes = [IsAuthenticated, IsCreatorPermission]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("submitted_at", "status")
    http_method_names = ("get", "patch", "head", "options")

    def get_queryset(self):
        return Deliverable.objects.filter(
            collaboration__creator=self.request.user
        ).select_related(
            "collaboration",
            "collaboration__campaign",
        )

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        deliverable = self.get_object()
        deliverable = Deliverable.objects.select_for_update().get(pk=deliverable.pk)
        collaboration = CollaborationRequest.objects.select_for_update().get(
            pk=deliverable.collaboration_id
        )
        if collaboration.status not in {
            CollaborationRequest.Status.ACCEPTED,
            CollaborationRequest.Status.IN_PROGRESS,
            CollaborationRequest.Status.SUBMITTED,
            CollaborationRequest.Status.REVISION_REQUESTED,
        }:
            return Response(
                {"detail": "The collaboration must be accepted before submission."},
                status=status.HTTP_409_CONFLICT,
            )
        if deliverable.status not in {
            Deliverable.Status.DRAFT,
            Deliverable.Status.REVISION_REQUESTED,
        }:
            return Response(
                {"detail": "This deliverable cannot be submitted in its current state."},
                status=status.HTTP_409_CONFLICT,
            )
        if not request.data.get("content_url"):
            return Response(
                {"content_url": "A submission URL is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = self.get_serializer(deliverable, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        next_status = (
            Deliverable.Status.RESUBMITTED
            if deliverable.status == Deliverable.Status.REVISION_REQUESTED
            else Deliverable.Status.SUBMITTED
        )
        if next_status not in DELIVERABLE_TRANSITIONS[deliverable.status]:
            return Response(
                {"detail": "This deliverable cannot make that state transition."},
                status=status.HTTP_409_CONFLICT,
            )
        submitted_at = deliverable.submitted_at or timezone.now()
        now = timezone.now()
        deliverable = serializer.save(
            status=next_status,
            submitted_at=submitted_at,
            resubmitted_at=(
                now
                if next_status == Deliverable.Status.RESUBMITTED
                else deliverable.resubmitted_at
            ),
        )
        sync_collaboration_status(collaboration)
        return Response(self.get_serializer(deliverable).data)


class PortfolioItemViewSet(ModelViewSet):
    serializer_class = PortfolioItemSerializer
    permission_classes = [IsAuthenticated, IsCreatorPermission]
    http_method_names = ("get", "post", "patch", "delete", "head", "options")

    def get_queryset(self):
        return PortfolioItem.objects.filter(creator=self.request.user)

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)
