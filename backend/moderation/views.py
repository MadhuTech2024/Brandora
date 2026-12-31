from django.contrib.auth.models import User
from django.db import transaction
from django.db import IntegrityError
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import PortfolioItem
from messaging.models import Conversation
from notifications.models import ApplicationNotification
from notifications.services import create_notification
from reviews.models import Review
from reviews.serializers import PublicReviewSerializer

from .models import (
    ModerationAction,
    ModerationAppeal,
    ModerationAuditEvent,
    Report,
)
from .services import apply_moderation_action, require_admin, validate_report_target


class ModerationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "limit"
    max_page_size = 100


def report_evidence(report):
    if report.target_type == Report.TargetType.USER:
        target = User.objects.filter(pk=report.target_id).select_related("profile").first()
        if target is None:
            return {"target_type": report.target_type, "target_id": report.target_id, "exists": False}
        return {
            "target_type": report.target_type,
            "target_id": report.target_id,
            "exists": True,
            "account_role": getattr(target.profile, "role", ""),
            "display_name": (
                target.profile.creator_display_name
                or target.profile.organization_name
                or target.username
            ),
            "is_suspended": getattr(target.profile, "is_suspended", False),
        }
    if report.target_type == Report.TargetType.CAMPAIGN:
        target = Campaign.objects.filter(pk=report.target_id).first()
        return {
            "target_type": report.target_type,
            "target_id": report.target_id,
            "exists": target is not None,
            "title": target.title if target else "",
            "status": target.status if target else "",
            "is_published": target.is_published if target else False,
        }
    if report.target_type == Report.TargetType.PORTFOLIO_ITEM:
        target = PortfolioItem.objects.filter(pk=report.target_id).first()
        return {
            "target_type": report.target_type,
            "target_id": report.target_id,
            "exists": target is not None,
            "title": target.title if target else "",
            "is_published": target.is_published if target else False,
        }
    if report.target_type == Report.TargetType.REVIEW:
        target = Review.objects.select_related(
            "reviewer",
            "reviewer__profile",
            "reviewer__advertiser_profile",
        ).filter(pk=report.target_id).first()
        return {
            "target_type": report.target_type,
            "target_id": report.target_id,
            "exists": target is not None,
            "rating": target.rating if target else None,
            "moderation_status": target.moderation_status if target else "",
            "reviewer_name": (
                PublicReviewSerializer(target).data["reviewer_name"]
                if target
                else ""
            ),
            "review_direction": (
                PublicReviewSerializer(target).data["review_direction"]
                if target
                else ""
            ),
            "feedback": target.feedback if target else "",
        }
    if report.target_type in {
        Report.TargetType.CONVERSATION,
        Report.TargetType.MESSAGE,
    }:
        target = (
            Conversation.objects.filter(pk=report.target_id).first()
            if report.target_type == Report.TargetType.CONVERSATION
            else None
        )
        return {
            "target_type": report.target_type,
            "target_id": report.target_id,
            "exists": target is not None,
            "private_message_body_excluded": True,
        }
    return {"target_type": report.target_type, "target_id": report.target_id, "exists": True}


class ReportSubmitView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        target_type = request.data.get("target_type")
        target_id = request.data.get("target_id")
        category = request.data.get("category")
        description = str(request.data.get("description", "")).strip()
        if target_type not in Report.TargetType.values:
            raise ValidationError({"target_type": "Choose a valid report target type."})
        if not isinstance(target_id, int) or target_id < 1:
            raise ValidationError({"target_id": "A valid target ID is required."})
        if category not in Report.Category.values:
            raise ValidationError({"category": "Choose a valid report category."})
        if len(description) > 2000:
            raise ValidationError({"description": "Description cannot exceed 2000 characters."})
        target = validate_report_target(request.user, target_type, target_id)
        if target is None:
            raise ValidationError({"target": "The report target is invalid or not accessible."})
        duplicate = Report.objects.filter(
            reporter=request.user,
            target_type=target_type,
            target_id=target_id,
            category=category,
            status__in={
                Report.Status.PENDING,
                Report.Status.UNDER_REVIEW,
            },
        ).exists()
        if duplicate:
            raise ValidationError({"detail": "An active report for this target already exists."})
        try:
            with transaction.atomic():
                report = Report.objects.create(
                    reporter=request.user,
                    target_type=target_type,
                    target_id=target_id,
                    category=category,
                    description=description,
                )
        except IntegrityError as exc:
            raise ValidationError(
                {"detail": "An active report for this target already exists."}
            ) from exc
        return Response({
            "id": report.pk,
            "target_type": report.target_type,
            "target_id": report.target_id,
            "category": report.category,
            "status": report.status,
            "created_at": report.created_at,
        }, status=201)


class ReportMineView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        queryset = Report.objects.filter(reporter=request.user)
        paginator = ModerationPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "target_type": item.target_type,
                "target_id": item.target_id,
                "category": item.category,
                "status": item.status,
                "created_at": item.created_at,
                "resolved_at": item.resolved_at,
            }
            for item in page or queryset
        ])


class AdminReportListView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        queryset = Report.objects.select_related(
            "reporter",
            "assigned_admin",
        )
        status_filter = request.query_params.get("status")
        category = request.query_params.get("category")
        search = request.query_params.get("search", "").strip()
        if status_filter:
            if status_filter not in Report.Status.values:
                raise ValidationError({"status": "Invalid report status."})
            queryset = queryset.filter(status=status_filter)
        if category:
            if category not in Report.Category.values:
                raise ValidationError({"category": "Invalid report category."})
            queryset = queryset.filter(category=category)
        if search:
            queryset = queryset.filter(
                description__icontains=search,
            )
        paginator = ModerationPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "category": item.category,
                "status": item.status,
                "target_type": item.target_type,
                "target_id": item.target_id,
                "created_at": item.created_at,
                "assigned_admin": item.assigned_admin_id,
            }
            for item in page or queryset
        ])


class AdminReportDetailView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, report_id):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        report = Report.objects.select_related(
            "reporter",
            "assigned_admin",
        ).filter(pk=report_id).first()
        if report is None:
            return Response({"detail": "Report not found."}, status=404)
        return Response({
            "id": report.pk,
            "target_type": report.target_type,
            "target_id": report.target_id,
            "category": report.category,
            "description": report.description,
            "status": report.status,
            "assigned_admin": report.assigned_admin_id,
            "resolution_notes": report.resolution_notes,
            "resolution_reason": report.resolution_reason,
            "created_at": report.created_at,
            "resolved_at": report.resolved_at,
            "evidence": report_evidence(report),
            "actions": [
                {
                    "id": item.pk,
                    "action_type": item.action_type,
                    "reason": item.reason,
                    "created_at": item.created_at,
                }
                for item in report.actions.select_related("administrator")
            ],
        })


class AdminReportAssignView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, report_id):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        report = Report.objects.select_for_update().filter(pk=report_id).first()
        if report is None:
            return Response({"detail": "Report not found."}, status=404)
        administrator_id = request.data.get("administrator")
        if administrator_id is not None:
            admin = User.objects.filter(
                pk=administrator_id,
                profile__role=UserProfile.Role.ADMIN,
            ).first()
            if admin is None:
                raise ValidationError({"administrator": "Choose a valid administrator."})
        else:
            admin = request.user
        report.assigned_admin = admin
        report.status = Report.Status.UNDER_REVIEW
        report.save(update_fields=("assigned_admin", "status", "updated_at"))
        return Response({
            "id": report.pk,
            "assigned_admin": report.assigned_admin_id,
            "status": report.status,
        })


class AdminReportResolveView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, report_id):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        reason = str(request.data.get("reason", "")).strip()
        notes = str(request.data.get("notes", "")).strip()
        if not reason:
            raise ValidationError({"reason": "A resolution reason is required."})
        if len(reason) > 500 or len(notes) > 3000:
            raise ValidationError({"reason": "Resolution fields exceed allowed lengths."})
        report = Report.objects.select_for_update().filter(pk=report_id).first()
        if report is None:
            return Response({"detail": "Report not found."}, status=404)
        if report.status in {Report.Status.RESOLVED, Report.Status.DISMISSED}:
            raise ValidationError({"status": "This report is already closed."})
        report.status = Report.Status.RESOLVED
        report.resolution_reason = reason
        report.resolution_notes = notes
        report.resolved_at = timezone.now()
        report.save(update_fields=("status", "resolution_reason", "resolution_notes", "resolved_at", "updated_at"))
        ModerationAuditEvent.objects.create(
            administrator=request.user,
            event_type="REPORT_RESOLVED",
            target_type=report.target_type,
            target_id=report.target_id,
            report=report,
            reason=reason,
            previous_state={"status": Report.Status.UNDER_REVIEW},
            resulting_state={"status": Report.Status.RESOLVED},
        )
        create_notification(
            recipient_id=report.reporter_id,
            actor=request.user,
            event_type=ApplicationNotification.EventType.MODERATION_ACTION,
            event_key=f"report:{report.pk}:resolved",
            title="Your report was resolved",
            description="A moderation report you submitted has been resolved.",
            related_entity_type=ApplicationNotification.RelatedEntityType.APPLICATION,
            related_entity_id=report.pk,
        )
        return Response({
            "id": report.pk,
            "status": report.status,
            "resolution_reason": report.resolution_reason,
            "resolved_at": report.resolved_at,
        })


class AdminReportDismissView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, report_id):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        reason = str(request.data.get("reason", "")).strip()
        if not reason or len(reason) > 500:
            raise ValidationError({"reason": "A reason of 1 to 500 characters is required."})
        report = Report.objects.select_for_update().filter(pk=report_id).first()
        if report is None:
            return Response({"detail": "Report not found."}, status=404)
        if report.status in {Report.Status.RESOLVED, Report.Status.DISMISSED}:
            raise ValidationError({"status": "This report is already closed."})
        report.status = Report.Status.DISMISSED
        report.resolution_reason = reason
        report.resolution_notes = str(request.data.get("notes", "")).strip()[:3000]
        report.resolved_at = timezone.now()
        report.save(update_fields=("status", "resolution_reason", "resolution_notes", "resolved_at", "updated_at"))
        ModerationAuditEvent.objects.create(
            administrator=request.user,
            event_type="REPORT_DISMISSED",
            target_type=report.target_type,
            target_id=report.target_id,
            report=report,
            reason=reason,
            previous_state={"status": Report.Status.UNDER_REVIEW},
            resulting_state={"status": Report.Status.DISMISSED},
        )
        create_notification(
            recipient_id=report.reporter_id,
            actor=request.user,
            event_type=ApplicationNotification.EventType.MODERATION_ACTION,
            event_key=f"report:{report.pk}:dismissed",
            title="Your report was reviewed",
            description="A moderation report you submitted was dismissed.",
            related_entity_type=ApplicationNotification.RelatedEntityType.APPLICATION,
            related_entity_id=report.pk,
        )
        return Response({
            "id": report.pk,
            "status": report.status,
            "resolution_reason": report.resolution_reason,
        })


class AdminModerationActionView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        action_type = request.data.get("action_type")
        target_type = request.data.get("target_type")
        target_id = request.data.get("target_id")
        reason = str(request.data.get("reason", "")).strip()
        report_id = request.data.get("report")
        if action_type not in ModerationAction.ActionType.values:
            raise ValidationError({"action_type": "Choose a valid moderation action."})
        if not isinstance(target_id, int) or target_id < 1:
            raise ValidationError({"target_id": "A valid target ID is required."})
        report = None
        if report_id is not None:
            report = Report.objects.filter(pk=report_id).first()
            if report is None:
                raise ValidationError({"report": "Report not found."})
        try:
            action, audit = apply_moderation_action(
                administrator=request.user,
                report=report,
                action_type=action_type,
                target_type=target_type,
                target_id=target_id,
                reason=reason,
            )
        except (PermissionError, ValueError) as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        return Response({
            "id": action.pk,
            "action_type": action.action_type,
            "target_type": action.target_type,
            "target_id": action.target_id,
            "reason": action.reason,
            "created_at": action.created_at,
        }, status=201)


class AdminOverviewView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        users = User.objects.all()
        suspended = users.filter(profile__is_suspended=True).count()
        return Response({
            "total_users": users.count(),
            "active_users": users.filter(is_active=True).count(),
            "suspended_users": suspended,
            "pending_reports": Report.objects.filter(status=Report.Status.PENDING).count(),
            "under_review_reports": Report.objects.filter(status=Report.Status.UNDER_REVIEW).count(),
            "resolved_reports": Report.objects.filter(status=Report.Status.RESOLVED).count(),
            "dismissed_reports": Report.objects.filter(status=Report.Status.DISMISSED).count(),
            "reported_portfolio_items": Report.objects.filter(
                target_type=Report.TargetType.PORTFOLIO_ITEM,
                status__in={Report.Status.PENDING, Report.Status.UNDER_REVIEW},
            ).count(),
            "reported_reviews": Report.objects.filter(
                target_type=Report.TargetType.REVIEW,
                status__in={Report.Status.PENDING, Report.Status.UNDER_REVIEW},
            ).count(),
            "open_appeals": ModerationAppeal.objects.filter(
                status__in={
                    ModerationAppeal.Status.SUBMITTED,
                    ModerationAppeal.Status.UNDER_REVIEW,
                },
            ).count(),
            "recent_actions": [
                {
                    "id": item.pk,
                    "action_type": item.action_type,
                    "target_type": item.target_type,
                    "target_id": item.target_id,
                    "created_at": item.created_at,
                }
                for item in ModerationAction.objects.select_related("administrator").order_by("-created_at")[:10]
            ],
        })


class AdminAuditLogView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        queryset = ModerationAuditEvent.objects.select_related(
            "administrator",
            "action",
            "report",
        )
        event_type = request.query_params.get("event_type")
        if event_type:
            queryset = queryset.filter(event_type__icontains=event_type)
        paginator = ModerationPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "event_type": item.event_type,
                "target_type": item.target_type,
                "target_id": item.target_id,
                "report": item.report_id,
                "reason": item.reason,
                "previous_state": item.previous_state,
                "resulting_state": item.resulting_state,
                "correlation_id": item.correlation_id,
                "created_at": item.created_at,
            }
            for item in page or queryset
        ])


class AppealSubmitView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        action_id = request.data.get("action")
        description = str(request.data.get("description", "")).strip()
        if not isinstance(action_id, int) or action_id < 1:
            raise ValidationError({"action": "A valid moderation action is required."})
        if not description or len(description) > 2000:
            raise ValidationError({"description": "Provide 1 to 2000 characters."})
        action = ModerationAction.objects.filter(pk=action_id).first()
        if action is None:
            raise ValidationError({"action": "Moderation action not found."})
        eligible = False
        if action.target_type == "USER":
            eligible = action.target_id == request.user.pk
        elif action.target_type == "PORTFOLIO_ITEM":
            portfolio = PortfolioItem.objects.filter(pk=action.target_id).first()
            eligible = bool(portfolio and portfolio.creator_id == request.user.pk)
        elif action.target_type == "REVIEW":
            review = Review.objects.filter(pk=action.target_id).first()
            eligible = bool(review and review.reviewee_id == request.user.pk)
        elif action.target_type == "CAMPAIGN":
            campaign = Campaign.objects.filter(pk=action.target_id).first()
            eligible = bool(campaign and campaign.advertiser_id == request.user.pk)
        if not eligible:
            raise ValidationError({"action": "You are not eligible to appeal this action."})
        duplicate = ModerationAppeal.objects.filter(
            appellant=request.user,
            action=action,
            status__in={
                ModerationAppeal.Status.SUBMITTED,
                ModerationAppeal.Status.UNDER_REVIEW,
            },
        ).exists()
        if duplicate:
            raise ValidationError({"detail": "An active appeal already exists."})
        appeal = ModerationAppeal.objects.create(
            appellant=request.user,
            action=action,
            description=description,
        )
        return Response({
            "id": appeal.pk,
            "action": appeal.action_id,
            "status": appeal.status,
            "created_at": appeal.created_at,
        }, status=201)


class AppealMineView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        queryset = ModerationAppeal.objects.filter(appellant=request.user)
        paginator = ModerationPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "action": item.action_id,
                "status": item.status,
                "decision_reason": item.decision_reason,
                "created_at": item.created_at,
                "decided_at": item.decided_at,
            }
            for item in page or queryset
        ])


class AdminAppealListView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        queryset = ModerationAppeal.objects.select_related(
            "appellant",
            "action",
            "decided_by",
        )
        paginator = ModerationPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response([
            {
                "id": item.pk,
                "appellant": item.appellant_id,
                "action": item.action_id,
                "status": item.status,
                "created_at": item.created_at,
            }
            for item in page or queryset
        ])


class AdminAppealDecideView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, appeal_id):
        if not require_admin(request.user):
            raise PermissionDenied("Administrator access is required.")
        decision = request.data.get("decision")
        reason = str(request.data.get("reason", "")).strip()
        if decision not in {
            ModerationAppeal.Status.ACCEPTED,
            ModerationAppeal.Status.REJECTED,
        }:
            raise ValidationError({"decision": "Choose ACCEPTED or REJECTED."})
        if not reason or len(reason) > 500:
            raise ValidationError({"reason": "Provide a reason of 1 to 500 characters."})
        with transaction.atomic():
            appeal = ModerationAppeal.objects.select_for_update().filter(pk=appeal_id).first()
            if appeal is None:
                return Response({"detail": "Appeal not found."}, status=404)
            if appeal.status in {
                ModerationAppeal.Status.ACCEPTED,
                ModerationAppeal.Status.REJECTED,
            }:
                raise ValidationError({"status": "This appeal is already decided."})
            appeal.status = decision
            appeal.decision_reason = reason
            appeal.decided_by = request.user
            appeal.decided_at = timezone.now()
            appeal.save(update_fields=("status", "decision_reason", "decided_by", "decided_at", "updated_at"))
            if decision == ModerationAppeal.Status.ACCEPTED:
                restoration = {
                    ModerationAction.ActionType.SUSPEND_USER: ModerationAction.ActionType.REINSTATE_USER,
                    ModerationAction.ActionType.HIDE_PORTFOLIO: ModerationAction.ActionType.RESTORE_PORTFOLIO,
                    ModerationAction.ActionType.HIDE_REVIEW: ModerationAction.ActionType.RESTORE_REVIEW,
                    ModerationAction.ActionType.RESTRICT_CAMPAIGN: ModerationAction.ActionType.RESTORE_CAMPAIGN,
                }.get(appeal.action.action_type)
                if restoration:
                    apply_moderation_action(
                        administrator=request.user,
                        report=appeal.action.report,
                        action_type=restoration,
                        target_type=appeal.action.target_type,
                        target_id=appeal.action.target_id,
                        reason=f"Appeal accepted: {reason[:450]}",
                    )
            ModerationAuditEvent.objects.create(
                administrator=request.user,
                action=appeal.action,
                event_type=f"APPEAL_{decision}",
                target_type=appeal.action.target_type,
                target_id=appeal.action.target_id,
                report=appeal.action.report,
                reason=reason,
                previous_state={"appeal_status": ModerationAppeal.Status.UNDER_REVIEW},
                resulting_state={"appeal_status": decision},
            )
            create_notification(
                recipient_id=appeal.appellant_id,
                actor=request.user,
                event_type=ApplicationNotification.EventType.MODERATION_ACTION,
                event_key=f"appeal:{appeal.pk}:decided:{decision}",
                title="Your appeal received a decision",
                description="A moderation appeal has been reviewed.",
                related_entity_type=ApplicationNotification.RelatedEntityType.APPLICATION,
                related_entity_id=appeal.pk,
            )
        return Response({
            "id": appeal.pk,
            "status": appeal.status,
            "decision_reason": appeal.decision_reason,
            "decided_at": appeal.decided_at,
        })
