from decimal import Decimal
from rest_framework import serializers

from accounts.models import UserProfile
from connections.privacy import can_view_profile

from .models import Conversation, Message, MessageAttachment
from .services import can_message


class ConversationCreateSerializer(serializers.Serializer):
    recipient_id = serializers.IntegerField(required=False, min_value=1)
    campaign_id = serializers.IntegerField(required=False, min_value=1)
    collaboration_id = serializers.IntegerField(required=False, min_value=1)

    def validate(self, attrs):
        context_fields = sum(
            field in attrs for field in ("campaign_id", "collaboration_id")
        )
        if context_fields > 1:
            raise serializers.ValidationError(
                "Choose either a campaign or collaboration context."
            )
        if "collaboration_id" in attrs and "recipient_id" in attrs:
            raise serializers.ValidationError(
                "Collaboration participants are derived from the collaboration."
            )
        if "campaign_id" not in attrs and "collaboration_id" not in attrs:
            if "recipient_id" not in attrs:
                raise serializers.ValidationError(
                    {"recipient_id": "This field is required for a general conversation."}
                )
        return attrs


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=4000, trim_whitespace=True)
    client_message_id = serializers.UUIDField()


class MessageAttachmentUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    client_message_id = serializers.UUIDField()
    body = serializers.CharField(max_length=4000, trim_whitespace=True, required=False,
                                 allow_blank=True)


class VoiceUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    client_message_id = serializers.UUIDField()
    duration_seconds = serializers.DecimalField(
        max_digits=9,
        decimal_places=3,
        min_value=Decimal("0.001"),
        max_value=120,
        required=False,
    )


class MessageAttachmentSerializer(serializers.ModelSerializer):
    delivery_url = serializers.SerializerMethodField()

    class Meta:
        model = MessageAttachment
        fields = (
            "id",
            "display_name",
            "content_type",
            "file_size",
            "duration_seconds",
            "created_at",
            "delivery_url",
        )
        read_only_fields = fields

    def get_delivery_url(self, obj):
        return (
            f"/api/messaging/conversations/{obj.message.conversation_id}"
            f"/attachments/{obj.pk}/"
        )


def _safe_display(user, requester):
    profile = getattr(user, "profile", None)
    if not profile:
        return "Brandora member", ""
    if not can_view_profile(requester, user):
        return (
            "Creator" if profile.role == UserProfile.Role.CREATOR else "Advertiser",
            "",
        )
    if profile.role == UserProfile.Role.CREATOR:
        return profile.creator_display_name or "Creator", profile.image_url
    advertiser_profile = getattr(user, "advertiser_profile", None)
    if advertiser_profile:
        return advertiser_profile.business_name or "Advertiser", advertiser_profile.logo_url
    return "Advertiser", ""


class MessageSerializer(serializers.ModelSerializer):
    sender_display_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()
    attachments = MessageAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Message
        fields = (
            "id",
            "message_type",
            "body",
            "sender_id",
            "sender_display_name",
            "sender_role",
            "client_message_id",
            "metadata",
            "created_at",
            "attachments",
        )
        read_only_fields = fields

    def get_sender_display_name(self, obj):
        requester = self.context["request"].user
        return _safe_display(obj.sender, requester)[0]

    def get_sender_role(self, obj):
        profile = getattr(obj.sender, "profile", None)
        return profile.role if profile else None


class ConversationSerializer(serializers.ModelSerializer):
    other_participant = serializers.SerializerMethodField()
    context = serializers.SerializerMethodField()
    last_message_preview = serializers.SerializerMethodField()
    unread_count = serializers.IntegerField(read_only=True)
    can_send = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = (
            "id",
            "context_type",
            "context",
            "other_participant",
            "created_at",
            "updated_at",
            "last_message_at",
            "last_message_preview",
            "unread_count",
            "can_send",
        )
        read_only_fields = fields

    def get_can_send(self, obj):
        return can_message(obj.creator, obj.advertiser)

    def get_other_participant(self, obj):
        requester = self.context["request"].user
        other = obj.advertiser if obj.creator_id == requester.pk else obj.creator
        display_name, avatar_url = _safe_display(other, requester)
        profile = getattr(other, "profile", None)
        return {
            "id": other.pk,
            "role": profile.role if profile else None,
            "display_name": display_name,
            "avatar_url": avatar_url,
        }

    def get_context(self, obj):
        if obj.context_type == Conversation.ContextType.GENERAL:
            return None
        can_disclose_campaign = (
            obj.campaign.status == "PUBLISHED"
            or obj.context_type == Conversation.ContextType.COLLABORATION
        )
        return {
            "type": obj.context_type,
            "campaign_id": obj.campaign_id if can_disclose_campaign else None,
            "campaign_title": obj.campaign.title if can_disclose_campaign else None,
        }

    def get_last_message_preview(self, obj):
        message_type = getattr(obj, "latest_message_type", None)
        if message_type is None:
            return None
        body = getattr(obj, "latest_message_body", "") or ""
        if message_type == Message.MessageType.VOICE:
            return "Voice message"
        if message_type == Message.MessageType.ATTACHMENT:
            return "Attachment"
        return body[:160]
