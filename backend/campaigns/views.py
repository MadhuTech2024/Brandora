from django.db.models import Count, Q, Sum
from django.db import transaction
from django.http import FileResponse
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from advertisers.permissions import IsAdvertiser
from collaborations.models import CollaborationRequest, Deliverable
from .lifecycle import CANCELLABLE_CAMPAIGN_STATUSES
from .models import Campaign, CampaignApplication, CampaignMedia
from .application_services import active_commitment_count
from .serializers import CampaignSerializer


class CampaignViewSet(ModelViewSet):
    serializer_class = CampaignSerializer
    permission_classes = [IsAuthenticated, IsAdvertiser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ("title", "description", "category")
    ordering_fields = ("created_at", "start_date", "budget", "title")
    ordering = ("-created_at",)

    def get_queryset(self):
        queryset = Campaign.objects.filter(advertiser=self.request.user)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        if self.action in {"update", "partial_update", "destroy", "cancel"}:
            return queryset.select_for_update()
        active_statuses = (
            CollaborationRequest.Status.PENDING,
            CollaborationRequest.Status.ACCEPTED,
            CollaborationRequest.Status.IN_PROGRESS,
            CollaborationRequest.Status.SUBMITTED,
            CollaborationRequest.Status.REVISION_REQUESTED,
        )
        return queryset.annotate(
            collaboration_count_annotation=Count("collaborations"),
            active_creator_count_annotation=Count(
                "collaborations",
                filter=Q(collaborations__status__in=active_statuses),
                distinct=True,
            ),
        )

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    def perform_create(self, serializer):
        campaign = serializer.save(advertiser=self.request.user)
        if campaign.status == Campaign.Status.PUBLISHED:
            campaign.is_published = True
            campaign.save(update_fields=("is_published",))

    def perform_update(self, serializer):
        campaign = serializer.instance
        max_creators = serializer.validated_data.get(
            "max_creators",
            campaign.max_creators,
        )
        if (
            max_creators is not None
            and active_commitment_count(campaign) > max_creators
        ):
            from rest_framework.exceptions import ValidationError

            raise ValidationError(
                {
                    "max_creators": (
                        "Maximum creators cannot be lower than existing active "
                        "commitments."
                    )
                }
            )
        updated = serializer.save()
        if updated.status == Campaign.Status.PUBLISHED:
            if not updated.is_published:
                updated.is_published = True
                updated.save(update_fields=("is_published",))
        elif updated.status == Campaign.Status.DRAFT:
            if updated.is_published:
                updated.is_published = False
                updated.save(update_fields=("is_published",))

    @action(detail=True, methods=["post"])
    def product_images(self, request, pk=None):
        campaign = self.get_object()
        uploaded = request.FILES.get("media_file")
        if uploaded is None:
            return Response(
                {"media_file": "Choose a JPEG, PNG, or WebP image."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from config.media_validation import validate_image_upload

        validate_image_upload(uploaded)
        media = CampaignMedia.objects.create(campaign=campaign, media_file=uploaded)
        return Response(
            {
                "id": media.pk,
                "url": request.build_absolute_uri(
                    f"/api/campaigns/{campaign.pk}/product_images/{media.pk}/"
                ),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["get"],
        url_path=r"product_images/(?P<media_id>\d+)",
    )
    def serve_product_image(self, request, pk=None, media_id=None):
        campaign = self.get_object()
        try:
            media = campaign.product_images.get(pk=media_id)
        except CampaignMedia.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        media.media_file.open("rb")
        return FileResponse(
            media.media_file,
            as_attachment=False,
            filename=media.media_file.name.rsplit("/", 1)[-1],
        )

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"product_images/(?P<media_id>\d+)",
    )
    def delete_product_image(self, request, pk=None, media_id=None):
        campaign = self.get_object()
        deleted, _ = campaign.product_images.filter(pk=media_id).delete()
        if not deleted:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _cancel_campaign(self, campaign):
        if campaign.status == Campaign.Status.CANCELLED:
            return None
        if campaign.status not in CANCELLABLE_CAMPAIGN_STATUSES:
            return Response(
                {"detail": "This campaign cannot be cancelled in its current state."},
                status=status.HTTP_409_CONFLICT,
            )

        campaign.status = Campaign.Status.CANCELLED
        campaign.save(update_fields=("status", "updated_at"))
        return None

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def cancel(self, request, pk=None):
        campaign = self.get_object()
        conflict = self._cancel_campaign(campaign)
        if conflict:
            return conflict
        return Response(self.get_serializer(campaign).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def publish_portfolio(self, request, pk=None):
        campaign = self.get_object()
        if campaign.status != Campaign.Status.COMPLETED:
            return Response(
                {"detail": "Only completed campaigns can be published."},
                status=status.HTTP_409_CONFLICT,
            )
        deliverables = Deliverable.objects.filter(
            collaboration__campaign=campaign
        )
        if deliverables.exists() and all(
            item.status == Deliverable.Status.APPROVED
            for item in deliverables
        ):
            campaign.is_published = True
            campaign.save(update_fields=("is_published",))
            return Response(self.get_serializer(campaign).data)
        return Response(
            {"detail": "Completed campaigns require approved deliverables."},
            status=status.HTTP_409_CONFLICT,
        )

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def unpublish_portfolio(self, request, pk=None):
        campaign = self.get_object()
        campaign.is_published = False
        campaign.save(update_fields=("is_published",))
        return Response(self.get_serializer(campaign).data)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        campaign = self.get_object()
        conflict = self._cancel_campaign(campaign)
        if conflict:
            return conflict
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        campaigns = self.get_queryset()
        active_statuses = (Campaign.Status.PUBLISHED, Campaign.Status.IN_PROGRESS)
        pending_requests = CollaborationRequest.objects.filter(
            campaign__advertiser=request.user,
            status=CollaborationRequest.Status.PENDING,
        ).count()
        pending_applications = CampaignApplication.objects.filter(
            campaign__advertiser=request.user,
            status=CampaignApplication.Status.PENDING,
        ).count()
        return Response(
            {
                "total_campaigns": campaigns.count(),
                "active_campaigns": campaigns.filter(status__in=active_statuses).count(),
                "completed_campaigns": campaigns.filter(
                    status=Campaign.Status.COMPLETED
                ).count(),
                "pending_requests": pending_requests,
                "pending_applications": pending_applications,
                "total_budget": campaigns.aggregate(total=Sum("budget"))["total"] or 0,
            }
        )
