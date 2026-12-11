from django.db.models import Count, Sum
from rest_framework import filters
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from advertisers.permissions import IsAdvertiser
from collaborations.models import CollaborationRequest
from .models import Campaign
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
        return queryset.annotate(collaboration_count_annotation=Count("collaborations"))

    def perform_create(self, serializer):
        serializer.save(advertiser=self.request.user)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        campaigns = self.get_queryset()
        active_statuses = (Campaign.Status.PUBLISHED, Campaign.Status.IN_PROGRESS)
        pending_requests = CollaborationRequest.objects.filter(
            campaign__advertiser=request.user,
            status=CollaborationRequest.Status.PENDING,
        ).count()
        return Response(
            {
                "total_campaigns": campaigns.count(),
                "active_campaigns": campaigns.filter(status__in=active_statuses).count(),
                "completed_campaigns": campaigns.filter(
                    status=Campaign.Status.COMPLETED
                ).count(),
                "pending_requests": pending_requests,
                "total_budget": campaigns.aggregate(total=Sum("budget"))["total"] or 0,
            }
        )
