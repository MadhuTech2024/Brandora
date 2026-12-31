from decimal import Decimal, InvalidOperation

from django.db.models import Q
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from django.http import FileResponse
from rest_framework.permissions import AllowAny

from advertisers.models import AdvertiserProfile

from .discovery_serializers import (
    CampaignDiscoverySerializer,
    build_connection_statuses,
)
from .models import Campaign, CampaignMedia


class CampaignDiscoveryQuerysetMixin:
    serializer_class = CampaignDiscoverySerializer
    permission_classes = [AllowAny]
    queryset = Campaign.objects.none()
    pagination_class = None

    def get_queryset(self):
        queryset = Campaign.objects.filter(
            status=Campaign.Status.PUBLISHED,
            is_moderation_restricted=False,
        ).select_related(
            "advertiser",
            "advertiser__profile",
            "advertiser__advertiser_profile",
        )
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(objective__icontains=search)
                | Q(category__icontains=search)
                | Q(deliverable_requirements__icontains=search)
            )
        for field in ("category", "location"):
            value = self.request.query_params.get(field, "").strip()
            if not value:
                continue
            if field == "category":
                queryset = queryset.filter(category__icontains=value)
            else:
                queryset = queryset.filter(
                    advertiser__advertiser_profile__visibility=(
                        AdvertiserProfile.Visibility.PUBLIC
                    ),
                    advertiser__advertiser_profile__location__icontains=value,
                )

        for query_param, lookup in (
            ("min_budget", "budget__gte"),
            ("max_budget", "budget__lte"),
        ):
            value = self.request.query_params.get(query_param)
            if value is not None:
                try:
                    amount = Decimal(value)
                except (InvalidOperation, TypeError, ValueError) as exc:
                    raise ValidationError(
                        {query_param: "Enter a valid non-negative amount."}
                    ) from exc
                if not amount.is_finite() or amount < 0:
                    raise ValidationError(
                        {query_param: "Enter a valid non-negative amount."}
                    )
                queryset = queryset.filter(**{lookup: amount})
        return queryset.order_by("-created_at", "-pk")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        campaigns = getattr(self, "_campaign_page", [])
        advertiser_ids = {campaign.advertiser_id for campaign in campaigns}
        context["connection_statuses"] = build_connection_statuses(
            self.request,
            advertiser_ids,
        )
        return context


class CampaignDiscoveryListView(CampaignDiscoveryQuerysetMixin, ListAPIView):
    from .pagination import CampaignDiscoveryPagination

    pagination_class = CampaignDiscoveryPagination

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        self._campaign_page = page or list(queryset)
        serializer = self.get_serializer(self._campaign_page, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        from rest_framework.response import Response

        return Response(serializer.data)


class CampaignDiscoveryDetailView(CampaignDiscoveryQuerysetMixin, RetrieveAPIView):
    lookup_url_kwarg = "campaign_id"

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        self._campaign_page = [instance]
        serializer = self.get_serializer(instance)
        from rest_framework.response import Response

        return Response(serializer.data)


class CampaignProductImageView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, campaign_id, media_id):
        campaign = Campaign.objects.filter(
            pk=campaign_id,
            status=Campaign.Status.PUBLISHED,
            is_moderation_restricted=False,
        ).first()
        if campaign is None:
            return Response(status=404)
        try:
            media = campaign.product_images.get(pk=media_id)
        except CampaignMedia.DoesNotExist:
            return Response(status=404)
        media.media_file.open("rb")
        return FileResponse(
            media.media_file,
            as_attachment=False,
            filename=media.media_file.name.rsplit("/", 1)[-1],
        )
