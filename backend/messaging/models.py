from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q


class Conversation(models.Model):
    class ContextType(models.TextChoices):
        GENERAL = "GENERAL", "General"
        CAMPAIGN = "CAMPAIGN", "Campaign"
        COLLABORATION = "COLLABORATION", "Collaboration"

    creator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="creator_conversations",
    )
    advertiser = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="advertiser_conversations",
    )
    campaign = models.ForeignKey(
        "campaigns.Campaign",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="conversations",
    )
    collaboration = models.ForeignKey(
        "collaborations.CollaborationRequest",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="conversations",
    )
    context_type = models.CharField(
        max_length=20,
        choices=ContextType.choices,
        default=ContextType.GENERAL,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-last_message_at", "-created_at", "-pk")
        constraints = [
            models.CheckConstraint(
                condition=~Q(creator=F("advertiser")),
                name="msg_conv_distinct_users",
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        context_type="GENERAL",
                        campaign__isnull=True,
                        collaboration__isnull=True,
                    )
                    | Q(
                        context_type="CAMPAIGN",
                        campaign__isnull=False,
                        collaboration__isnull=True,
                    )
                    | Q(
                        context_type="COLLABORATION",
                        campaign__isnull=False,
                        collaboration__isnull=False,
                    )
                ),
                name="msg_conv_one_context",
            ),
            models.UniqueConstraint(
                fields=("creator", "advertiser"),
                condition=Q(context_type="GENERAL"),
                name="msg_unique_general",
            ),
            models.UniqueConstraint(
                fields=("creator", "advertiser", "campaign"),
                condition=Q(context_type="CAMPAIGN"),
                name="msg_unique_campaign",
            ),
            models.UniqueConstraint(
                fields=("creator", "advertiser", "collaboration"),
                condition=Q(context_type="COLLABORATION"),
                name="msg_unique_collab",
            ),
        ]
        indexes = [
            models.Index(
                fields=("creator", "-last_message_at"),
                name="msg_creator_recent_idx",
            ),
            models.Index(
                fields=("advertiser", "-last_message_at"),
                name="msg_advertiser_recent_idx",
            ),
        ]

    def clean(self):
        errors = {}
        creator_profile = getattr(self.creator, "profile", None)
        advertiser_profile = getattr(self.advertiser, "profile", None)
        if not creator_profile or creator_profile.role != "CREATOR":
            errors["creator"] = "The conversation creator must have the Creator role."
        if not advertiser_profile or advertiser_profile.role != "ADVERTISER":
            errors["advertiser"] = "The conversation advertiser must have the Advertiser role."
        if self.creator_id == self.advertiser_id:
            errors["advertiser"] = "A user cannot have a conversation with themselves."
        if self.campaign_id and self.campaign.advertiser_id != self.advertiser_id:
            errors["campaign"] = "The campaign must belong to the conversation advertiser."
        if self.context_type == self.ContextType.GENERAL:
            if self.campaign_id or self.collaboration_id:
                errors["context_type"] = "A general conversation cannot have campaign context."
        elif self.context_type == self.ContextType.CAMPAIGN:
            if not self.campaign_id or self.collaboration_id:
                errors["context_type"] = "A campaign conversation requires only a campaign."
        elif self.context_type == self.ContextType.COLLABORATION:
            if not self.collaboration_id or not self.campaign_id:
                errors["context_type"] = "A collaboration conversation requires its campaign."
            elif (
                self.collaboration.creator_id != self.creator_id
                or self.collaboration.advertiser_id != self.advertiser_id
                or self.collaboration.campaign_id != self.campaign_id
            ):
                errors["collaboration"] = (
                    "The collaboration must match the conversation participants and campaign."
                )
        if errors:
            raise ValidationError(errors)


class ConversationParticipant(models.Model):
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    user = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="conversation_participations",
    )
    last_read_at = models.DateTimeField(null=True, blank=True)
    last_read_message = models.ForeignKey(
        "Message",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="read_by_participants",
    )
    unread_count = models.PositiveIntegerField(default=0)
    archived = models.BooleanField(default=False)
    muted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("conversation", "user"),
                name="msg_unique_participant",
            )
        ]
        indexes = [
            models.Index(
                fields=("user", "archived", "conversation"),
                name="msg_user_inbox_idx",
            )
        ]

    def clean(self):
        if self.conversation_id and self.user_id not in (
            self.conversation.creator_id,
            self.conversation.advertiser_id,
        ):
            raise ValidationError(
                {"user": "A participant must be the conversation creator or advertiser."}
            )
        if (
            self.last_read_message_id
            and self.last_read_message.conversation_id != self.conversation_id
        ):
            raise ValidationError(
                {"last_read_message": "The read cursor must belong to this conversation."}
            )

    def save(self, *args, **kwargs):
        self.full_clean(validate_unique=False, validate_constraints=False)
        return super().save(*args, **kwargs)


class Message(models.Model):
    class MessageType(models.TextChoices):
        TEXT = "TEXT", "Text"
        VOICE = "VOICE", "Voice"
        ATTACHMENT = "ATTACHMENT", "Attachment"

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="sent_messages",
    )
    message_type = models.CharField(
        max_length=12,
        choices=MessageType.choices,
        default=MessageType.TEXT,
    )
    body = models.CharField(max_length=4000, blank=True)
    client_message_id = models.UUIDField()
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        constraints = [
            models.UniqueConstraint(
                fields=("sender", "client_message_id"),
                name="msg_unique_sender_uuid",
            )
        ]
        indexes = [
            models.Index(
                fields=("conversation", "-created_at", "-id"),
                name="msg_message_cursor_idx",
            )
        ]

    def clean(self):
        errors = {}
        if self.conversation_id and self.sender_id and not ConversationParticipant.objects.filter(
            conversation_id=self.conversation_id,
            user_id=self.sender_id,
        ).exists():
            errors["sender"] = "The sender must participate in this conversation."
        if self.message_type == self.MessageType.TEXT:
            if not self.body or not self.body.strip():
                errors["body"] = "Text messages cannot be empty."
            elif len(self.body) > 4000:
                errors["body"] = "Text messages cannot exceed 4,000 characters."
        elif self.body and len(self.body) > 4000:
            errors["body"] = "Message text cannot exceed 4,000 characters."
        if self.pk and self.message_type != self.MessageType.TEXT:
            attachments = self.attachments.all()
            if not attachments.exists():
                errors["message_type"] = "Voice and attachment messages require an attachment."
            elif self.message_type == self.MessageType.VOICE and attachments.count() != 1:
                errors["message_type"] = "A voice message must have exactly one attachment."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.pk:
            original = type(self).objects.filter(pk=self.pk).values().first()
            if original:
                mutable_values = {
                    "conversation_id": self.conversation_id,
                    "sender_id": self.sender_id,
                    "message_type": self.message_type,
                    "body": self.body,
                    "client_message_id": self.client_message_id,
                    "metadata": self.metadata,
                    "created_at": self.created_at,
                }
                if any(original[field] != value for field, value in mutable_values.items()):
                    raise ValidationError("Messages cannot be changed after they are sent.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Messages cannot be deleted.")


class MessageAttachment(models.Model):
    message = models.ForeignKey(
        Message,
        on_delete=models.CASCADE,
        related_name="attachments",
    )
    storage_key = models.CharField(max_length=512, unique=True, editable=False)
    display_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=128)
    file_size = models.PositiveBigIntegerField()
    duration_seconds = models.DecimalField(
        max_digits=9,
        decimal_places=3,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def clean(self):
        normalized_key = (self.storage_key or "").replace("\\", "/")
        key_parts = normalized_key.split("/")
        if (
            not normalized_key
            or normalized_key.startswith("/")
            or ":" in normalized_key
            or any(part in ("", ".", "..") for part in key_parts)
        ):
            raise ValidationError({"storage_key": "Storage keys must be opaque relative keys."})
        if (
            not self.display_name
            or self.display_name in (".", "..")
            or "/" in self.display_name
            or "\\" in self.display_name
            or any(ord(character) < 32 for character in self.display_name)
        ):
            raise ValidationError({"display_name": "A safe display filename is required."})
        if not self.file_size or self.file_size <= 0:
            raise ValidationError({"file_size": "Attachments must not be empty."})
