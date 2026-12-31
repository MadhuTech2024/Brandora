from django.contrib.auth.models import User
from django.db.models import Count, Prefetch, Q
from django.db.models.functions import Cast
from django.db.models import TextField
from rest_framework.response import Response
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from campaigns.models import Campaign
from collaborations.models import PortfolioItem
from connections.models import Connection
from connections.privacy import is_approved_connection

from .pagination import DiscoveryPagination
from .serializers import CreatorDiscoverySerializer, OrganizationDiscoverySerializer


def connection_statuses(request, target_ids):
    if not request.user.is_authenticated:
        return {}
    connections = Connection.objects.filter(
        Q(requester_id=request.user.pk, recipient_id__in=target_ids)
        | Q(recipient_id=request.user.pk, requester_id__in=target_ids)
    ).select_related("requester", "recipient")

    statuses = {}
    for connection in connections:
        target_id = (
            connection.recipient_id
            if connection.requester_id == request.user.pk
            else connection.requester_id
        )
        previous = statuses.get(target_id)
        if previous is not None and previous["status"] == Connection.Status.ACCEPTED:
            continue
        statuses[target_id] = {
            "id": connection.pk,
            "status": connection.status,
            "connected": connection.status == Connection.Status.ACCEPTED,
            "direction": (
                "OUTGOING"
                if connection.requester_id == request.user.pk
                else "INCOMING"
            ),
        }
    return statuses


class CreatorDiscoveryView(ListAPIView):
    serializer_class = CreatorDiscoverySerializer
    pagination_class = DiscoveryPagination
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = User.objects.filter(
            profile__role=UserProfile.Role.CREATOR,
        ).select_related("profile")

        public_or_allowed_ids = []
        for creator in queryset:
            profile = creator.profile
            allowed = profile.visibility == UserProfile.Visibility.PUBLIC
            if self.request.user.is_authenticated:
                allowed = allowed or creator.pk == self.request.user.pk
                allowed = allowed or is_approved_connection(
                    self.request.user,
                    creator,
                )
            if allowed:
                public_or_allowed_ids.append(creator.pk)
        queryset = User.objects.filter(
            pk__in=public_or_allowed_ids,
        ).select_related("profile").prefetch_related(
            Prefetch(
                "portfolio_items",
                queryset=PortfolioItem.objects.filter(
                    is_private=False
                ).order_by("-created_at"),
                to_attr="public_portfolio_items",
            )
        )

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(profile__creator_display_name__icontains=search)
                | Q(profile__bio__icontains=search)
                | Q(profile__niche__icontains=search)
                | Q(profile__location__icontains=search)
            )

        category = self.request.query_params.get("category", "").strip()
        if category:
            queryset = queryset.annotate(
                discovery_categories=Cast(
                    "profile__categories",
                    TextField(),
                )
            ).filter(discovery_categories__icontains=category)
        niche = self.request.query_params.get("niche", "").strip()
        if niche:
            queryset = queryset.filter(profile__niche__icontains=niche)
        skill = self.request.query_params.get("skill", "").strip()
        if skill:
            queryset = queryset.annotate(
                discovery_skills=Cast("profile__skills", TextField())
            ).filter(discovery_skills__icontains=skill)
        language = self.request.query_params.get("language", "").strip()
        if language:
            queryset = queryset.annotate(
                discovery_languages=Cast("profile__languages", TextField())
            ).filter(discovery_languages__icontains=language)
        location = self.request.query_params.get("location", "").strip()
        if location:
            queryset = queryset.filter(profile__location__icontains=location)

        ordering = self.request.query_params.get("ordering", "").strip()
        if ordering.lstrip("-") in {
            "profile__creator_display_name",
            "profile__audience_size",
            "profile__starting_price",
        }:
            queryset = queryset.order_by(ordering, "id")
        else:
            queryset = queryset.order_by("profile__creator_display_name", "id")
        return queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if hasattr(self, "_discovery_page"):
            target_ids = [obj.pk for obj in self._discovery_page]
            context["connection_statuses"] = connection_statuses(
                self.request,
                target_ids,
            )
        return context

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        self._discovery_page = page or list(queryset)
        serializer = self.get_serializer(
            self._discovery_page,
            many=True,
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)


class OrganizationDiscoveryView(ListAPIView):
    serializer_class = OrganizationDiscoverySerializer
    pagination_class = DiscoveryPagination
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = User.objects.filter(
            profile__role=UserProfile.Role.ADVERTISER,
        ).select_related("profile", "advertiser_profile").annotate(
            published_campaign_count=Count(
                "campaigns",
                filter=Q(campaigns__status=Campaign.Status.PUBLISHED),
            )
        )

        public_or_allowed_ids = []
        for organization in queryset:
            profile = getattr(organization, "advertiser_profile", None)
            if profile is None:
                continue
            allowed = profile.visibility == AdvertiserProfile.Visibility.PUBLIC
            if self.request.user.is_authenticated:
                allowed = allowed or organization.pk == self.request.user.pk
                allowed = allowed or is_approved_connection(
                    self.request.user,
                    organization,
                )
            if allowed:
                public_or_allowed_ids.append(organization.pk)
        queryset = User.objects.filter(
            pk__in=public_or_allowed_ids,
        ).select_related("profile", "advertiser_profile").annotate(
            published_campaign_count=Count(
                "campaigns",
                filter=Q(campaigns__status=Campaign.Status.PUBLISHED),
            )
        )

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(advertiser_profile__business_name__icontains=search)
                | Q(advertiser_profile__description__icontains=search)
            )
        industry = self.request.query_params.get("industry", "").strip()
        if industry:
            queryset = queryset.filter(
                advertiser_profile__industry__icontains=industry
            )
        category = self.request.query_params.get("category", "").strip()
        if category:
            queryset = queryset.annotate(
                discovery_categories=Cast(
                    "advertiser_profile__categories",
                    TextField(),
                )
            ).filter(discovery_categories__icontains=category)
        location = self.request.query_params.get("location", "").strip()
        if location:
            queryset = queryset.filter(
                advertiser_profile__location__icontains=location
            )

        ordering = self.request.query_params.get("ordering", "").strip()
        if ordering.lstrip("-") in {
            "advertiser_profile__business_name",
            "advertiser_profile__industry",
        }:
            queryset = queryset.order_by(ordering, "id")
        else:
            queryset = queryset.order_by("advertiser_profile__business_name", "id")
        return queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if hasattr(self, "_discovery_page"):
            target_ids = [obj.pk for obj in self._discovery_page]
            context["connection_statuses"] = connection_statuses(
                self.request,
                target_ids,
            )
        return context

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        self._discovery_page = page or list(queryset)
        serializer = self.get_serializer(
            self._discovery_page,
            many=True,
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)
