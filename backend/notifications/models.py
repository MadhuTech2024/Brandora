from django.db import models


class ApplicationNotification(models.Model):
    class EventType(models.TextChoices):
        SUBMITTED = "APPLICATION_SUBMITTED", "Application submitted"
        ACCEPTED = "APPLICATION_ACCEPTED", "Application accepted"
        REJECTED = "APPLICATION_REJECTED", "Application rejected"
        WITHDRAWN = "APPLICATION_WITHDRAWN", "Application withdrawn"
        COLLABORATION_REQUESTED = (
            "COLLABORATION_REQUESTED",
            "Collaboration requested",
        )
        COLLABORATION_ACCEPTED = (
            "COLLABORATION_ACCEPTED",
            "Collaboration accepted",
        )
        COLLABORATION_REJECTED = (
            "COLLABORATION_REJECTED",
            "Collaboration rejected",
        )
        MESSAGE_RECEIVED = "MESSAGE_RECEIVED", "Message received"
        REVIEW_PUBLISHED = "REVIEW_PUBLISHED", "Review published"
        PAYMENT_INITIATED = "PAYMENT_INITIATED", "Payment initiated"
        PAYMENT_CONFIRMED = "PAYMENT_CONFIRMED", "Payment confirmed"
        PAYMENT_FAILED = "PAYMENT_FAILED", "Payment failed"
        PAYOUT_REQUESTED = "PAYOUT_REQUESTED", "Payout requested"
        PAYOUT_COMPLETED = "PAYOUT_COMPLETED", "Payout completed"
        PAYOUT_FAILED = "PAYOUT_FAILED", "Payout failed"
        REFUND_INITIATED = "REFUND_INITIATED", "Refund initiated"
        REFUND_COMPLETED = "REFUND_COMPLETED", "Refund completed"
        MODERATION_ACTION = "MODERATION_ACTION", "Moderation action"

    class RelatedEntityType(models.TextChoices):
        APPLICATION = "application", "Application"
        COLLABORATION = "collaboration", "Collaboration"
        CONVERSATION = "conversation", "Conversation"
        REVIEW = "review", "Review"

    recipient = models.ForeignKey(
        "auth.User",
        on_delete=models.CASCADE,
        related_name="application_notifications",
    )
    actor = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        related_name="created_application_notifications",
        null=True,
        blank=True,
    )
    application = models.ForeignKey(
        "campaigns.CampaignApplication",
        on_delete=models.PROTECT,
        related_name="notifications",
        null=True,
        blank=True,
    )
    event_type = models.CharField(max_length=32, choices=EventType.choices)
    event_key = models.CharField(max_length=180, unique=True)
    title = models.CharField(max_length=180)
    description = models.TextField()
    related_entity_type = models.CharField(
        max_length=32,
        choices=RelatedEntityType.choices,
        blank=True,
    )
    related_entity_id = models.PositiveBigIntegerField(null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(
                fields=("recipient", "read_at", "-created_at"),
                name="app_notice_recipient_read_idx",
            ),
            models.Index(
                fields=("recipient", "-created_at", "-id"),
                name="app_notice_recent_idx",
            ),
        ]
