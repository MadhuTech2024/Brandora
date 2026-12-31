from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import filters, generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from .application_serializers import (
    CampaignApplicationRejectionSerializer,
    CampaignApplicationSerializer,
    CampaignApplicationSubmissionSerializer,
)
from .application_services import (
    accept_application,
    reject_application,
    submit_application,
    withdraw_application,
)
from .models import Campaign, CampaignApplication


class IsCreator(BasePermission):
    message = "Creator access is required."

    def has_permission(self, request, view):
        profile = getattr(request.user, "profile", None)
        return bool(
            request.user
            and request.user.is_authenticated
            and profile
            and profile.role == UserProfile.Role.CREATOR
        )


class IsOrganization(BasePermission):
    message = "Organization access is required."

    def has_permission(self, request, view):
        profile = getattr(request.user, "profile", None)
        return bool(
            request.user
            and request.user.is_authenticated
            and profile
            and profile.role == UserProfile.Role.ADVERTISER
        )


def _application_queryset():
    return CampaignApplication.objects.select_related(
        "campaign",
        "campaign__advertiser",
        "campaign__advertiser__advertiser_profile",
        "creator",
        "creator__profile",
        "resulting_collaboration",
    ).prefetch_related("history", "portfolio_items")


class SubmitCampaignApplicationView(APIView):
    permission_classes = [IsAuthenticated, IsCreator]

    def post(self, request, campaign_id):
        campaign = get_object_or_404(Campaign, pk=campaign_id)
        serializer = CampaignApplicationSubmissionSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        application = submit_application(
            campaign_id=campaign.pk,
            creator=request.user,
            proposal_message=serializer.validated_data["proposal_message"],
            compensation=serializer.validated_data.get("proposed_compensation"),
            portfolio_items=serializer.validated_data.get("portfolio_item_ids", []),
        )
        return Response(
            CampaignApplicationSerializer(application, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class CreatorCampaignApplicationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsCreator]
    serializer_class = CampaignApplicationSerializer

    def get_queryset(self):
        queryset = _application_queryset().filter(creator=self.request.user)
        campaign_id = self.request.query_params.get("campaign_id")
        if campaign_id:
            try:
                campaign_id = int(campaign_id)
            except ValueError as exc:
                raise ValidationError(
                    {"campaign_id": "Enter a valid campaign ID."}
                ) from exc
            queryset = queryset.filter(campaign_id=campaign_id)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            if status_filter not in CampaignApplication.Status.values:
                raise ValidationError({"status": "Choose a valid application status."})
            queryset = queryset.filter(status=status_filter)
        return queryset


class CreatorCampaignApplicationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsCreator]
    serializer_class = CampaignApplicationSerializer
    queryset = _application_queryset()

    def get_queryset(self):
        return super().get_queryset().filter(creator=self.request.user)


class WithdrawCampaignApplicationView(APIView):
    permission_classes = [IsAuthenticated, IsCreator]

    def post(self, request, application_id):
        application = get_object_or_404(
            CampaignApplication.objects.filter(creator=request.user),
            pk=application_id,
        )
        application = withdraw_application(
            application_id=application.pk,
            creator=request.user,
        )
        application = _application_queryset().get(pk=application.pk)
        return Response(
            CampaignApplicationSerializer(application, context={"request": request}).data
        )


class ManagedCampaignApplicationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsOrganization]
    serializer_class = CampaignApplicationSerializer
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ("created_at", "proposed_compensation", "status")
    ordering = ("-created_at", "-pk")

    def get_queryset(self):
        queryset = _application_queryset().filter(
            campaign__advertiser=self.request.user
        )
        campaign_id = self.request.query_params.get("campaign_id")
        if campaign_id:
            try:
                campaign_id = int(campaign_id)
            except ValueError as exc:
                raise ValidationError(
                    {"campaign_id": "Enter a valid campaign ID."}
                ) from exc
            queryset = queryset.filter(campaign_id=campaign_id)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            if status_filter not in CampaignApplication.Status.values:
                raise ValidationError({"status": "Choose a valid application status."})
            queryset = queryset.filter(status=status_filter)
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(campaign__title__icontains=search)
                | Q(proposal_message__icontains=search)
                | Q(
                    creator__profile__visibility=UserProfile.Visibility.PUBLIC,
                    creator__profile__creator_display_name__icontains=search,
                )
            )
        return queryset


class ManagedCampaignApplicationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsOrganization]
    serializer_class = CampaignApplicationSerializer
    queryset = _application_queryset()
    lookup_url_kwarg = "application_id"

    def get_queryset(self):
        return super().get_queryset().filter(
            campaign__advertiser=self.request.user
        )


class AcceptCampaignApplicationView(APIView):
    permission_classes = [IsAuthenticated, IsOrganization]

    def post(self, request, application_id):
        application = accept_application(
            application_id=application_id,
            advertiser=request.user,
        )
        application = _application_queryset().get(pk=application.pk)
        return Response(
            CampaignApplicationSerializer(application, context={"request": request}).data
        )


class RejectCampaignApplicationView(APIView):
    permission_classes = [IsAuthenticated, IsOrganization]

    def post(self, request, application_id):
        reason_serializer = CampaignApplicationRejectionSerializer(data=request.data)
        reason_serializer.is_valid(raise_exception=True)
        application = reject_application(
            application_id=application_id,
            advertiser=request.user,
            reason=reason_serializer.validated_data.get("reason", ""),
        )
        application = _application_queryset().get(pk=application.pk)
        return Response(
            CampaignApplicationSerializer(application, context={"request": request}).data
        )
