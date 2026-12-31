from django.contrib.auth.models import User
from django.db import models


class Report(models.Model):
    class TargetType(models.TextChoices):
        USER = "USER", "User"
        CAMPAIGN = "CAMPAIGN", "Campaign"
        PORTFOLIO_ITEM = "PORTFOLIO_ITEM", "Portfolio item"
        REVIEW = "REVIEW", "Review"
        CONVERSATION = "CONVERSATION", "Conversation"
        MESSAGE = "MESSAGE", "Message"

    class Category(models.TextChoices):
        SPAM = "SPAM", "Spam"
        HARASSMENT = "HARASSMENT", "Harassment or abusive behavior"
        MISLEADING = "MISLEADING", "Misleading information"
        FRAUD = "FRAUD", "Fraud or suspicious activity"
        INTELLECTUAL_PROPERTY = "INTELLECTUAL_PROPERTY", "Intellectual property"
        INAPPROpriate = "INAPPROPRIATE", "Inappropriate content"
        IMPersonation = "IMPERSONATION", "Impersonation"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        UNDER_REVIEW = "UNDER_REVIEW", "Under review"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    reporter = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="submitted_moderation_reports",
    )
    target_type = models.CharField(max_length=30, choices=TargetType.choices)
    target_id = models.PositiveBigIntegerField()
    category = models.CharField(max_length=30, choices=Category.choices)
    description = models.TextField(max_length=2000, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    assigned_admin = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="assigned_moderation_reports",
        null=True,
        blank=True,
    )
    resolution_notes = models.TextField(max_length=3000, blank=True)
    resolution_reason = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(fields=("status", "-created_at")),
            models.Index(fields=("category", "status", "-created_at")),
            models.Index(fields=("reporter", "status", "-created_at")),
            models.Index(fields=("target_type", "target_id")),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("reporter", "target_type", "target_id"),
                condition=models.Q(status__in=("PENDING", "UNDER_REVIEW")),
                name="unique_active_report_per_target",
            ),
        ]


class ModerationAction(models.Model):
    class ActionType(models.TextChoices):
        WARN_USER = "WARN_USER", "Warn user"
        SUSPEND_USER = "SUSPEND_USER", "Suspend user"
        REINSTATE_USER = "REINSTATE_USER", "Reinstate user"
        HIDE_PORTFOLIO = "HIDE_PORTFOLIO", "Hide portfolio item"
        RESTORE_PORTFOLIO = "RESTORE_PORTFOLIO", "Restore portfolio item"
        HIDE_REVIEW = "HIDE_REVIEW", "Hide review"
        RESTORE_REVIEW = "RESTORE_REVIEW", "Restore review"
        RESTRICT_CAMPAIGN = "RESTRICT_CAMPAIGN", "Restrict campaign"
        RESTORE_CAMPAIGN = "RESTORE_CAMPAIGN", "Restore campaign"

    administrator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="moderation_actions",
    )
    report = models.ForeignKey(
        Report,
        on_delete=models.PROTECT,
        related_name="actions",
        null=True,
        blank=True,
    )
    action_type = models.CharField(max_length=30, choices=ActionType.choices)
    target_type = models.CharField(max_length=30)
    target_id = models.PositiveBigIntegerField()
    reason = models.CharField(max_length=500)
    previous_state = models.JSONField(default=dict)
    resulting_state = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(fields=("target_type", "target_id", "-created_at")),
            models.Index(fields=("administrator", "-created_at")),
        ]


class ModerationAuditEvent(models.Model):
    administrator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="moderation_audit_events",
    )
    action = models.ForeignKey(
        ModerationAction,
        on_delete=models.PROTECT,
        related_name="audit_events",
        null=True,
        blank=True,
    )
    event_type = models.CharField(max_length=80)
    target_type = models.CharField(max_length=30)
    target_id = models.PositiveBigIntegerField()
    report = models.ForeignKey(
        Report,
        on_delete=models.PROTECT,
        related_name="audit_events",
        null=True,
        blank=True,
    )
    reason = models.CharField(max_length=500, blank=True)
    previous_state = models.JSONField(default=dict)
    resulting_state = models.JSONField(default=dict)
    metadata = models.JSONField(default=dict)
    correlation_id = models.CharField(max_length=180, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(fields=("target_type", "target_id", "-created_at")),
            models.Index(fields=("event_type", "-created_at")),
        ]


class ModerationAppeal(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        UNDER_REVIEW = "UNDER_REVIEW", "Under review"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"

    appellant = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="moderation_appeals",
    )
    action = models.ForeignKey(
        ModerationAction,
        on_delete=models.PROTECT,
        related_name="appeals",
    )
    description = models.TextField(max_length=2000)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.SUBMITTED,
    )
    decision_reason = models.CharField(max_length=500, blank=True)
    decided_by = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="decided_moderation_appeals",
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        constraints = [
            models.UniqueConstraint(
                fields=("appellant", "action"),
                condition=~models.Q(status__in=("ACCEPTED", "REJECTED")),
                name="unique_active_moderation_appeal",
            ),
        ]
