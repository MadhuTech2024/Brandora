from django.db import transaction
from django.utils import timezone

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import PortfolioItem
from messaging.models import Conversation, Message
from notifications.models import ApplicationNotification
from notifications.services import create_notification
from reviews.models import Review

from .models import (
    ModerationAction,
    ModerationAuditEvent,
    Report,
)


def require_admin(user):
    profile = getattr(user, "profile", None)
    return bool(
        user
        and user.is_authenticated
        and profile
        and profile.role == UserProfile.Role.ADMIN
    )


def validate_report_target(reporter, target_type, target_id):
    if target_type == Report.TargetType.USER:
        from django.contrib.auth.models import User
        target = User.objects.filter(pk=target_id).first()
        if target is None or target.pk == reporter.pk:
            return None
        return {"type": "user", "id": target.pk}
    if target_type == Report.TargetType.CAMPAIGN:
        target = Campaign.objects.filter(pk=target_id).first()
        return {"type": "campaign", "id": target.pk} if target else None
    if target_type == Report.TargetType.PORTFOLIO_ITEM:
        target = PortfolioItem.objects.filter(pk=target_id).first()
        return {"type": "portfolio_item", "id": target.pk} if target else None
    if target_type == Report.TargetType.REVIEW:
        from connections.privacy import can_view_profile

        target = Review.objects.select_related("reviewee").filter(
            pk=target_id,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        ).first()
        if (
            target is None
            or target.reviewer_id == reporter.pk
            or not can_view_profile(reporter, target.reviewee)
        ):
            return None
        return {"type": "review", "id": target.pk}
    if target_type == Report.TargetType.CONVERSATION:
        target = Conversation.objects.filter(
            pk=target_id,
        ).filter(
            creator=reporter,
        ).first() or Conversation.objects.filter(
            pk=target_id,
            advertiser=reporter,
        ).first()
        return {"type": "conversation", "id": target.pk} if target else None
    if target_type == Report.TargetType.MESSAGE:
        target = Message.objects.select_related(
            "conversation",
        ).filter(
            pk=target_id,
        ).filter(
            conversation__creator=reporter,
        ).first() or Message.objects.select_related(
            "conversation",
        ).filter(
            pk=target_id,
            conversation__advertiser=reporter,
        ).first()
        return {"type": "message", "id": target.pk} if target else None
    return None


@transaction.atomic
def apply_moderation_action(*, administrator, report, action_type, target_type, target_id, reason):
    if not require_admin(administrator):
        raise PermissionError("Administrator access is required.")
    if not reason or not reason.strip():
        raise ValueError("A moderation reason is required.")

    previous = {}
    resulting = {}

    if action_type in {
        ModerationAction.ActionType.SUSPEND_USER,
        ModerationAction.ActionType.REINSTATE_USER,
        ModerationAction.ActionType.WARN_USER,
    }:
        from django.contrib.auth.models import User
        target = User.objects.select_related("profile").filter(pk=target_id).first()
        if target is None or target.profile.role == UserProfile.Role.ADMIN:
            raise ValueError("This account cannot be moderated.")
        previous = {
            "is_active": target.is_active,
            "is_suspended": target.profile.is_suspended,
        }
        if action_type == ModerationAction.ActionType.SUSPEND_USER:
            target.profile.is_suspended = True
            target.profile.suspended_at = timezone.now()
            target.profile.suspension_reason = reason[:500]
            target.profile.save(
                update_fields=("is_suspended", "suspended_at", "suspension_reason")
            )
            target.is_active = False
            target.save(update_fields=("is_active",))
            resulting = {"is_active": False, "is_suspended": True}
        elif action_type == ModerationAction.ActionType.REINSTATE_USER:
            target.profile.is_suspended = False
            target.profile.suspended_at = None
            target.profile.suspension_reason = ""
            target.profile.save(
                update_fields=("is_suspended", "suspended_at", "suspension_reason")
            )
            target.is_active = True
            target.save(update_fields=("is_active",))
            resulting = {"is_active": True, "is_suspended": False}
        else:
            resulting = {"warning": True}
    elif action_type in {
        ModerationAction.ActionType.HIDE_PORTFOLIO,
        ModerationAction.ActionType.RESTORE_PORTFOLIO,
    }:
        target = PortfolioItem.objects.select_for_update().filter(pk=target_id).first()
        if target is None:
            raise ValueError("Portfolio item not found.")
        previous = {"is_published": target.is_published, "is_private": target.is_private}
        if action_type == ModerationAction.ActionType.HIDE_PORTFOLIO:
            target.is_published = False
            target.is_private = True
            target.save(update_fields=("is_published", "is_private"))
        else:
            original_action = ModerationAction.objects.filter(
                action_type=ModerationAction.ActionType.HIDE_PORTFOLIO,
                target_type="PORTFOLIO_ITEM",
                target_id=target_id,
            ).order_by("-created_at", "-pk").first()
            if original_action:
                target.is_published = bool(
                    original_action.previous_state.get("is_published", target.is_published)
                )
                target.is_private = bool(
                    original_action.previous_state.get("is_private", target.is_private)
                )
            target.save(update_fields=("is_published", "is_private"))
        resulting = {"is_published": target.is_published, "is_private": target.is_private}
    elif action_type in {
        ModerationAction.ActionType.HIDE_REVIEW,
        ModerationAction.ActionType.RESTORE_REVIEW,
    }:
        target = Review.objects.select_for_update().filter(pk=target_id).first()
        if target is None:
            raise ValueError("Review not found.")
        previous = {"moderation_status": target.moderation_status}
        target.moderation_status = (
            Review.ModerationStatus.HIDDEN
            if action_type == ModerationAction.ActionType.HIDE_REVIEW
            else Review.ModerationStatus.PUBLISHED
        )
        if action_type == ModerationAction.ActionType.RESTORE_REVIEW:
            original_action = ModerationAction.objects.filter(
                action_type=ModerationAction.ActionType.HIDE_REVIEW,
                target_type="REVIEW",
                target_id=target_id,
            ).order_by("-created_at", "-pk").first()
            if original_action:
                target.moderation_status = original_action.previous_state.get(
                    "moderation_status",
                    target.moderation_status,
                )
        target.save(update_fields=("moderation_status", "updated_at"))
        resulting = {"moderation_status": target.moderation_status}
    elif action_type in {
        ModerationAction.ActionType.RESTRICT_CAMPAIGN,
        ModerationAction.ActionType.RESTORE_CAMPAIGN,
    }:
        target = Campaign.objects.select_for_update().filter(pk=target_id).first()
        if target is None:
            raise ValueError("Campaign not found.")
        previous = {"is_published": target.is_published, "status": target.status}
        if action_type == ModerationAction.ActionType.RESTRICT_CAMPAIGN:
            target.is_moderation_restricted = True
            target.save(
                update_fields=("is_moderation_restricted", "updated_at")
            )
        else:
            target.is_moderation_restricted = False
            original_action = ModerationAction.objects.filter(
                action_type=ModerationAction.ActionType.RESTRICT_CAMPAIGN,
                target_type="CAMPAIGN",
                target_id=target_id,
            ).order_by("-created_at", "-pk").first()
            if original_action:
                target.is_published = bool(
                    original_action.previous_state.get(
                        "is_published",
                        target.is_published,
                    )
                )
                target.status = original_action.previous_state.get(
                    "status",
                    target.status,
                )
            target.save(
                update_fields=(
                    "is_moderation_restricted",
                    "is_published",
                    "status",
                    "updated_at",
                )
            )
        resulting = {"is_published": target.is_published, "status": target.status}
    else:
        raise ValueError("Unsupported moderation action.")

    action = ModerationAction.objects.create(
        administrator=administrator,
        report=report,
        action_type=action_type,
        target_type=target_type,
        target_id=target_id,
        reason=reason[:500],
        previous_state=previous,
        resulting_state=resulting,
    )
    audit = ModerationAuditEvent.objects.create(
        administrator=administrator,
        action=action,
        event_type=f"MODERATION_{action_type}",
        target_type=target_type,
        target_id=target_id,
        report=report,
        reason=reason[:500],
        previous_state=previous,
        resulting_state=resulting,
    )
    if action_type in {
        ModerationAction.ActionType.SUSPEND_USER,
        ModerationAction.ActionType.REINSTATE_USER,
        ModerationAction.ActionType.HIDE_PORTFOLIO,
        ModerationAction.ActionType.RESTORE_PORTFOLIO,
        ModerationAction.ActionType.HIDE_REVIEW,
        ModerationAction.ActionType.RESTORE_REVIEW,
        ModerationAction.ActionType.RESTRICT_CAMPAIGN,
        ModerationAction.ActionType.RESTORE_CAMPAIGN,
    }:
        notification_recipient = None
        if target_type == "USER":
            notification_recipient = target_id
        elif target_type == "PORTFOLIO_ITEM":
            notification_recipient = target.creator_id
        elif target_type == "REVIEW":
            notification_recipient = target.reviewee_id
        elif target_type == "CAMPAIGN":
            notification_recipient = target.advertiser_id
        if notification_recipient:
            create_notification(
                recipient_id=notification_recipient,
                actor=administrator,
                event_type=ApplicationNotification.EventType.MODERATION_ACTION,
                event_key=f"moderation:{action.pk}:notification",
                title="A moderation action was applied",
                description="An account or published content status changed after review.",
                related_entity_type=(
                    ApplicationNotification.RelatedEntityType.REVIEW
                    if target_type == "REVIEW"
                    else ApplicationNotification.RelatedEntityType.COLLABORATION
                    if target_type == "PORTFOLIO_ITEM"
                    else ApplicationNotification.RelatedEntityType.APPLICATION
                ),
                related_entity_id=target_id,
            )
        if target_type == "REVIEW":
            outcome = (
                "hidden"
                if action_type == ModerationAction.ActionType.HIDE_REVIEW
                else "restored"
            )
            create_notification(
                recipient_id=target.reviewer_id,
                actor=administrator,
                event_type=ApplicationNotification.EventType.MODERATION_ACTION,
                event_key=f"moderation:{action.pk}:reviewer",
                title="Your review's status was updated",
                description=f"A review you submitted was {outcome} after moderation.",
                related_entity_type=ApplicationNotification.RelatedEntityType.REVIEW,
                related_entity_id=target.pk,
            )
    return action, audit
