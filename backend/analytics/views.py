from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from campaigns.models import Campaign

from .services import (
    admin_overview,
    campaign_analytics,
    creator_collaborations,
    creator_earnings,
    creator_overview,
    creator_reviews,
    organization_applications,
    organization_campaigns,
    organization_overview,
    organization_spending,
    parse_date_range,
)


def require_role(request, role):
    profile = getattr(request.user, "profile", None)
    if not profile or profile.role != role:
        raise PermissionDenied("Your account role cannot access this analytics endpoint.")


def date_range(request):
    try:
        return parse_date_range(request)
    except ValueError as exc:
        raise ValidationError({"date_range": str(exc)}) from exc


class CreatorOverviewAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.CREATOR)
        start, end = date_range(request)
        return Response(creator_overview(request.user, start, end))


class CreatorEarningsAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.CREATOR)
        start, end = date_range(request)
        return Response(creator_earnings(request.user, start, end))


class CreatorCollaborationsAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.CREATOR)
        start, end = date_range(request)
        return Response(creator_collaborations(request.user, start, end))


class CreatorReviewsAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.CREATOR)
        start, end = date_range(request)
        return Response(creator_reviews(request.user, start, end))


class OrganizationOverviewAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.ADVERTISER)
        start, end = date_range(request)
        return Response(organization_overview(request.user, start, end))


class OrganizationCampaignsAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.ADVERTISER)
        start, end = date_range(request)
        return Response(organization_campaigns(request.user, start, end))


class OrganizationApplicationsAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.ADVERTISER)
        start, end = date_range(request)
        return Response(organization_applications(request.user, start, end))


class OrganizationSpendingAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.ADVERTISER)
        start, end = date_range(request)
        return Response(organization_spending(request.user, start, end))


class CampaignAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, campaign_id):
        campaign = Campaign.objects.filter(
            pk=campaign_id,
            advertiser=request.user,
        ).first()
        if campaign is None:
            return Response({"detail": "Campaign analytics not found."}, status=404)
        return Response(campaign_analytics(campaign))


class AdminAnalyticsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        require_role(request, UserProfile.Role.ADMIN)
        start, end = date_range(request)
        return Response(admin_overview(start, end))
