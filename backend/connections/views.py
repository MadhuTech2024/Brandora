from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from collaborations.models import Deliverable, PortfolioItem
from campaigns.models import Campaign

from .models import Connection
from .privacy import (
    can_view_profile,
    is_approved_connection,
    visible_portfolio_items,
)
from .serializers import ConnectionRequestSerializer, ConnectionSerializer


class ConnectionRequestCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = ConnectionRequestSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        recipient = serializer.validated_data["recipient"]
        if recipient.pk == request.user.pk:
            raise ValidationError(
                {"detail": "Users cannot connect with themselves."}
            )
        requester = User.objects.select_for_update().get(pk=request.user.pk)
        recipient = User.objects.select_for_update().get(pk=recipient.pk)

        existing_pending = Connection.objects.filter(status=Connection.Status.PENDING).filter(
            requester=requester,
            recipient=recipient,
        ).exists() or Connection.objects.filter(
            status=Connection.Status.PENDING,
            requester=recipient,
            recipient=requester,
        ).exists()
        if existing_pending:
            raise ValidationError(
                {"detail": "A pending connection request already exists."}
            )

        existing_accepted = Connection.objects.filter(
            status=Connection.Status.ACCEPTED,
        ).filter(
            requester=requester,
            recipient=recipient,
        ).exists() or Connection.objects.filter(
            status=Connection.Status.ACCEPTED,
            requester=recipient,
            recipient=requester,
        ).exists()
        if existing_accepted:
            raise ValidationError(
                {"detail": "These users are already connected."}
            )

        connection = Connection.objects.create(
            requester=requester,
            recipient=recipient,
            status=Connection.Status.PENDING,
        )
        return Response(
            ConnectionSerializer(connection).data,
            status=status.HTTP_201_CREATED,
        )


class ConnectionRequestListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = Connection.objects.filter(
            requester=request.user,
        ) | Connection.objects.filter(
            recipient=request.user,
        )
        direction = request.query_params.get("direction")
        if direction == "incoming":
            queryset = Connection.objects.filter(recipient=request.user)
        elif direction == "outgoing":
            queryset = Connection.objects.filter(requester=request.user)
        state = request.query_params.get("status")
        if state:
            allowed = {choice for choice, _ in Connection.Status.choices}
            if state not in allowed:
                return Response(
                    {"status": "Choose PENDING, ACCEPTED, REJECTED, or CANCELLED."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            queryset = queryset.filter(status=state)
        queryset = queryset.select_related("requester", "recipient").order_by("-created_at")
        return Response(ConnectionSerializer(queryset, many=True).data)


class ConnectionStatusView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, user_id):
        target = User.objects.filter(pk=user_id).select_related("profile").first()
        if target is None:
            return Response(
                {"detail": "User not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not request.user.is_authenticated:
            return Response(
                {"status": None, "connected": False, "can_view_profile": False},
            )
        connection = Connection.objects.filter(
            requester=request.user,
            recipient=target,
        ).order_by("-created_at").first()
        if connection is None:
            connection = Connection.objects.filter(
                requester=target,
                recipient=request.user,
            ).order_by("-created_at").first()
        return Response(
            {
                "status": connection.status if connection else None,
                "connected": bool(
                    connection
                    and connection.status == Connection.Status.ACCEPTED
                ),
                "can_view_profile": can_view_profile(request.user, target),
            }
        )


class ConnectionActionView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk, action):
        connection = Connection.objects.select_for_update().select_related(
            "requester",
            "recipient",
        ).filter(pk=pk).first()
        if connection is None:
            return Response(
                {"detail": "Connection request not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if action == "accept":
            if connection.recipient_id != request.user.pk:
                return Response(
                    {"detail": "Only the recipient can accept this request."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if connection.status != Connection.Status.PENDING:
                return Response(
                    {"detail": "This request cannot be accepted."},
                    status=status.HTTP_409_CONFLICT,
                )
            existing_accepted = Connection.objects.filter(
                status=Connection.Status.ACCEPTED,
            ).filter(
                requester=connection.requester,
                recipient=connection.recipient,
            ).exists() or Connection.objects.filter(
                status=Connection.Status.ACCEPTED,
                requester=connection.recipient,
                recipient=connection.requester,
            ).exists()
            if existing_accepted:
                return Response(
                    {"detail": "These users are already connected."},
                    status=status.HTTP_409_CONFLICT,
                )
            connection.status = Connection.Status.ACCEPTED
            connection.responded_at = timezone.now()
        elif action == "reject":
            if connection.recipient_id != request.user.pk:
                return Response(
                    {"detail": "Only the recipient can reject this request."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if connection.status != Connection.Status.PENDING:
                return Response(
                    {"detail": "This request cannot be rejected."},
                    status=status.HTTP_409_CONFLICT,
                )
            connection.status = Connection.Status.REJECTED
            connection.responded_at = timezone.now()
        elif action == "cancel":
            if connection.requester_id != request.user.pk:
                return Response(
                    {"detail": "Only the requester can cancel this request."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if connection.status != Connection.Status.PENDING:
                return Response(
                    {"detail": "This request cannot be cancelled."},
                    status=status.HTTP_409_CONFLICT,
                )
            connection.status = Connection.Status.CANCELLED
            connection.responded_at = timezone.now()
        else:
            return Response(
                {"detail": "Unsupported connection action."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        connection.save(update_fields=("status", "responded_at", "updated_at"))
        return Response(ConnectionSerializer(connection).data)


class DisconnectConnectionView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def delete(self, request, pk):
        connection = Connection.objects.select_for_update().filter(pk=pk).first()
        if connection is None:
            return Response(
                {"detail": "Connection not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if request.user.pk not in (connection.requester_id, connection.recipient_id):
            return Response(
                {"detail": "You cannot disconnect this connection."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if connection.status != Connection.Status.ACCEPTED:
            return Response(
                {"detail": "Only accepted connections can be disconnected."},
                status=status.HTTP_409_CONFLICT,
            )
        connection.status = Connection.Status.CANCELLED
        connection.responded_at = timezone.now()
        connection.save(update_fields=("status", "responded_at", "updated_at"))
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicCreatorProfileView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, creator_id):
        creator = User.objects.filter(
            pk=creator_id,
            profile__role=UserProfile.Role.CREATOR,
        ).select_related("profile").first()
        if creator is None:
            return Response(
                {"detail": "Creator profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not can_view_profile(request.user, creator):
            return Response(
                {
                    "id": creator.pk,
                    "display_name": "Private creator",
                    "visibility": "PRIVATE",
                    "is_private": True,
                }
            )
        portfolio = visible_portfolio_items(request.user, creator).values(
            "id",
            "title",
            "description",
            "category",
            "platform",
            "external_url",
            "image_url",
            "is_private",
        )
        return Response(
            {
                "id": creator.pk,
                "display_name": creator.profile.creator_display_name,
                "profile_picture": creator.profile.image_url,
                "biography": creator.profile.bio,
                "category": (
                    creator.profile.categories[0]
                    if creator.profile.categories
                    else ""
                ),
                "skills": creator.profile.categories,
                "languages": [],
                "social_links": {},
                "location": creator.profile.location,
                "platforms": creator.profile.platforms,
                "audience_size": creator.profile.audience_size,
                "starting_price": str(creator.profile.starting_price),
                "visibility": creator.profile.visibility,
                "is_private": False,
                "portfolio": list(portfolio),
            }
        )


class PublicOrganizationProfileView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, organization_id):
        organization = User.objects.filter(
            pk=organization_id,
            profile__role=UserProfile.Role.ADVERTISER,
        ).select_related("profile", "advertiser_profile").first()
        if organization is None:
            return Response(
                {"detail": "Organization profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not can_view_profile(request.user, organization):
            return Response(
                {
                    "id": organization.pk,
                    "name": "Private organization",
                    "visibility": "PRIVATE",
                    "is_private": True,
                }
            )
        profile = getattr(organization, "advertiser_profile", None)
        if profile is None:
            return Response(
                {
                    "id": organization.pk,
                    "name": organization.profile.organization_name,
                    "industry": "",
                    "description": "",
                    "location": "",
                    "logo": "",
                    "website": "",
                    "visibility": "PRIVATE",
                    "is_private": True,
                }
            )
        return Response(
            {
                "id": organization.pk,
                "name": profile.business_name,
                "industry": profile.industry,
                "description": profile.description,
                "location": profile.location,
                "logo": profile.logo_url,
                "website": profile.website,
                "visibility": profile.visibility,
                "is_private": False,
                "portfolio": [
                    {
                        "id": campaign.pk,
                        "title": campaign.title,
                        "description": campaign.description,
                        "category": campaign.category,
                        "platforms": campaign.platforms,
                        "objective": campaign.objective,
                        "end_date": campaign.end_date,
                    }
                    for campaign in Campaign.objects.filter(
                        advertiser=organization,
                        status=Campaign.Status.COMPLETED,
                        is_published=True,
                    ).prefetch_related("collaborations__deliverables")
                    if (
                        campaign.collaborations.exists()
                        and any(
                            collaboration.deliverables.exists()
                            for collaboration in campaign.collaborations.all()
                        )
                        and all(
                            deliverable.status == Deliverable.Status.APPROVED
                            for collaboration in campaign.collaborations.all()
                            for deliverable in collaboration.deliverables.all()
                        )
                    )
                ],
            }
        )
