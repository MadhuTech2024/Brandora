from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.http import FileResponse, Http404
from django.core.files.storage import FileSystemStorage
from django.utils import timezone
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny

from advertisers.permissions import IsAdvertiser
from campaigns.application_services import ensure_capacity
from campaigns.models import Campaign
from notifications.models import ApplicationNotification
from notifications.services import create_notification
from reviews.models import Review
from .models import CollaborationRequest, Deliverable, PortfolioItem, SavedCreator
from .serializers import (
    CollaborationRequestSerializer,
    CreatorSummarySerializer,
    CreatorCollaborationSerializer,
    DeliverableSerializer,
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
        from connections.privacy import is_approved_connection

        public_or_connected_ids = []
        for creator in User.objects.filter(
            profile__role=UserProfile.Role.CREATOR
        ).select_related("profile"):
            if (
                creator.profile.visibility == "PUBLIC"
                or is_approved_connection(self.request.user, creator)
            ):
                public_or_connected_ids.append(creator.pk)
        return User.objects.filter(
            pk__in=public_or_connected_ids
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
        queryset = SavedCreator.objects.filter(advertiser=self.request.user).select_related(
            "creator",
            "creator__profile",
        )
        creator_ids = self.request.query_params.get("creator_ids")
        if creator_ids is not None:
            try:
                ids = [int(value) for value in creator_ids.split(",") if value]
            except ValueError as exc:
                raise ValidationError(
                    {"creator_ids": "Use a comma-separated list of creator IDs."}
                ) from exc
            queryset = queryset.filter(creator_id__in=ids)
        return queryset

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
        ).annotate(
            has_submitted_review=Exists(
                Review.objects.filter(
                    collaboration_id=OuterRef("pk"),
                    reviewer_id=self.request.user.pk,
                )
            )
        ).select_related("creator", "creator__profile", "campaign")
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                campaign = Campaign.objects.select_for_update().get(
                    pk=serializer.validated_data["campaign"].pk,
                    advertiser=self.request.user,
                )
                if campaign.status == Campaign.Status.CANCELLED:
                    raise ValidationError(
                        {
                            "campaign_id": (
                                "Cancelled campaigns cannot receive new "
                                "collaboration requests."
                            )
                        }
                    )
                ensure_capacity(campaign)
                collaboration = serializer.save(
                    advertiser=self.request.user,
                    campaign=campaign,
                )
                create_notification(
                    recipient_id=collaboration.creator_id,
                    actor=self.request.user,
                    event_type=ApplicationNotification.EventType.COLLABORATION_REQUESTED,
                    event_key=(
                        f"collaboration:{collaboration.pk}:requested:"
                        f"{collaboration.creator_id}"
                    ),
                    title="New collaboration request",
                    description=(
                        f"You received a collaboration request for "
                        f"{collaboration.campaign.title}."
                    ),
                    related_entity_type=(
                        ApplicationNotification.RelatedEntityType.COLLABORATION
                    ),
                    related_entity_id=collaboration.pk,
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
        queryset = Deliverable.objects.filter(
            collaboration__advertiser=self.request.user
        ).select_related(
            "collaboration",
            "collaboration__campaign",
            "collaboration__creator",
            "collaboration__creator__profile",
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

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
        ).annotate(
            has_submitted_review=Exists(
                Review.objects.filter(
                    collaboration_id=OuterRef("pk"),
                    reviewer_id=self.request.user.pk,
                )
            )
        ).select_related(
            "advertiser",
            "advertiser__advertiser_profile",
            "campaign",
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        elif self.request.query_params.get("active") == "true":
            queryset = queryset.exclude(
                status__in=(
                    CollaborationRequest.Status.PENDING,
                    CollaborationRequest.Status.REJECTED,
                    CollaborationRequest.Status.COMPLETED,
                )
            )
        return queryset

    def create(self, request, *args, **kwargs):
        raise MethodNotAllowed(request.method)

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
        if decision == CollaborationRequest.Status.ACCEPTED:
            campaign = Campaign.objects.select_for_update().get(
                pk=collaboration.campaign_id
            )
            if campaign.status == Campaign.Status.CANCELLED:
                return Response(
                    {"detail": "This campaign no longer accepts invitations."},
                    status=status.HTTP_409_CONFLICT,
                )
        collaboration.status = decision
        collaboration.responded_at = timezone.now()
        collaboration.save(update_fields=("status", "responded_at", "updated_at"))
        if (
            decision == CollaborationRequest.Status.ACCEPTED
            and collaboration.budget is not None
        ):
            from payments.services import ensure_agreement
            ensure_agreement(
                collaboration,
                source=(
                    "APPLICATION"
                    if hasattr(collaboration, "source_application")
                    and collaboration.source_application is not None
                    else "COLLABORATION"
                ),
            )
        event_type = (
            ApplicationNotification.EventType.COLLABORATION_ACCEPTED
            if decision == CollaborationRequest.Status.ACCEPTED
            else ApplicationNotification.EventType.COLLABORATION_REJECTED
        )
        decision_label = (
            "accepted"
            if decision == CollaborationRequest.Status.ACCEPTED
            else "rejected"
        )
        create_notification(
            recipient_id=collaboration.advertiser_id,
            actor=request.user,
            event_type=event_type,
            event_key=(
                f"collaboration:{collaboration.pk}:{decision.lower()}:"
                f"{collaboration.advertiser_id}"
            ),
            title=f"Collaboration {decision_label}",
            description=(
                f"Your collaboration request for "
                f"{collaboration.campaign.title} was {decision_label}."
            ),
            related_entity_type=(
                ApplicationNotification.RelatedEntityType.COLLABORATION
            ),
            related_entity_id=collaboration.pk,
        )
        return Response(self.get_serializer(collaboration).data)


class CreatorDeliverableViewSet(ModelViewSet):
    serializer_class = CreatorDeliverableSerializer
    permission_classes = [IsAuthenticated, IsCreatorPermission]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("submitted_at", "status")
    http_method_names = ("get", "patch", "head", "options")

    def get_queryset(self):
        queryset = Deliverable.objects.filter(
            collaboration__creator=self.request.user
        ).select_related(
            "collaboration",
            "collaboration__campaign",
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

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


class PublicCreatorPortfolioView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, creator_id):
        from django.contrib.auth.models import User
        from accounts.models import UserProfile
        from connections.privacy import can_view_profile, visible_portfolio_items

        creator = User.objects.filter(
            pk=creator_id,
            profile__role=UserProfile.Role.CREATOR,
        ).select_related("profile").first()
        if creator is None:
            raise Http404
        if not can_view_profile(request.user, creator):
            return Response(
                {
                    "id": creator.pk,
                    "is_private": True,
                    "items": [],
                }
            )

        queryset = visible_portfolio_items(request.user, creator).filter(
            is_published=True
        )
        if request.query_params.get("category"):
            queryset = queryset.filter(
                category__icontains=request.query_params["category"]
            )
        page = int(request.query_params.get("page", 1))
        if page < 1:
            page = 1
        page_size = 12
        start = (page - 1) * page_size
        items = queryset[start:start + page_size]
        data = [
            {
                "id": item.pk,
                "title": item.title,
                "description": item.description,
                "category": item.category,
                "platform": item.platform,
                "external_url": item.external_url,
                "image_url": item.image_url,
                "is_private": item.is_private,
                "media_available": bool(item.media_file),
            }
            for item in items
        ]
        return Response(
            {
                "id": creator.pk,
                "is_private": creator.profile.visibility == "PRIVATE",
                "count": queryset.count(),
                "items": data,
            }
        )


class PortfolioMediaView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, item_id):
        from connections.privacy import can_view_profile, can_view_portfolio_item

        item = PortfolioItem.objects.select_related(
            "creator",
            "creator__profile",
        ).filter(pk=item_id).first()
        if item is None:
            raise Http404
        if not can_view_profile(request.user, item.creator):
            return Response(
                {"detail": "This portfolio media is not available."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not can_view_portfolio_item(request.user, item):
            return Response(
                {"detail": "This portfolio media is not available."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not item.is_published and not (
            request.user.is_authenticated
            and request.user.pk == item.creator_id
        ):
            return Response(
                {"detail": "This portfolio media is not published."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not item.media_file:
            return Response(
                {"detail": "No media file is available."},
                status=status.HTTP_404_NOT_FOUND,
            )
        try:
            file_handle = item.media_file.open("rb")
        except (FileNotFoundError, OSError):
            return Response(
                {"detail": "Media file not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        download = request.query_params.get("download") == "1"
        return FileResponse(
            file_handle,
            as_attachment=download,
            filename=item.media_file.name.rsplit("/", 1)[-1],
        )
