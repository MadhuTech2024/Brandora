from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.core.files.storage import FileSystemStorage
from django.conf import settings
import os
import uuid
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest
from connections.models import Connection
from notifications.models import ApplicationNotification
from notifications.services import create_notification

from .exceptions import Conflict
from .models import Conversation, ConversationParticipant, Message, MessageAttachment


MESSAGING_COLLABORATION_STATUSES = (
    CollaborationRequest.Status.ACCEPTED,
    CollaborationRequest.Status.IN_PROGRESS,
    CollaborationRequest.Status.SUBMITTED,
    CollaborationRequest.Status.REVISION_REQUESTED,
)


def has_accepted_connection(creator, advertiser):
    return Connection.objects.filter(
        status=Connection.Status.ACCEPTED,
        requester=creator,
        recipient=advertiser,
    ).exists() or Connection.objects.filter(
        status=Connection.Status.ACCEPTED,
        requester=advertiser,
        recipient=creator,
    ).exists()


def has_eligible_collaboration(creator, advertiser, campaign=None):
    collaborations = CollaborationRequest.objects.filter(
        creator=creator,
        advertiser=advertiser,
        status__in=MESSAGING_COLLABORATION_STATUSES,
    )
    if campaign is not None:
        collaborations = collaborations.filter(campaign=campaign)
    return collaborations.exists()


def can_message(creator, advertiser):
    return has_accepted_connection(creator, advertiser) or has_eligible_collaboration(
        creator,
        advertiser,
    )


def _role(user):
    try:
        return user.profile.role
    except UserProfile.DoesNotExist:
        return None


def _resolve_parties(actor, recipient_id):
    actor_role = _role(actor)
    if actor_role not in (UserProfile.Role.CREATOR, UserProfile.Role.ADVERTISER):
        raise PermissionDenied("Only Creators and Advertisers can use messaging.")
    if not recipient_id:
        raise ValidationError({"recipient_id": "This field is required for this context."})

    recipient = User.objects.filter(
        pk=recipient_id,
        profile__role__in=(UserProfile.Role.CREATOR, UserProfile.Role.ADVERTISER),
    ).first()
    if recipient is None or recipient.pk == actor.pk:
        raise NotFound("The other conversation participant was not found.")

    recipient_role = _role(recipient)
    if recipient_role == actor_role:
        raise ValidationError(
            {"recipient_id": "Conversations must pair one Creator and one Advertiser."}
        )
    if actor_role == UserProfile.Role.CREATOR:
        return actor, recipient
    return recipient, actor


def _conversation_context(actor, payload):
    recipient_id = payload.get("recipient_id")
    campaign_id = payload.get("campaign_id")
    collaboration_id = payload.get("collaboration_id")

    if collaboration_id:
        collaboration = CollaborationRequest.objects.select_related(
            "creator__profile",
            "advertiser__profile",
            "campaign",
        ).filter(pk=collaboration_id).first()
        if collaboration is None or actor.pk not in (
            collaboration.creator_id,
            collaboration.advertiser_id,
        ):
            raise NotFound("The collaboration context was not found.")
        if (
            collaboration.campaign.advertiser_id != collaboration.advertiser_id
            or collaboration.status not in MESSAGING_COLLABORATION_STATUSES
        ):
            raise PermissionDenied("This collaboration does not permit messaging.")
        return (
            collaboration.creator,
            collaboration.advertiser,
            collaboration.campaign,
            collaboration,
            Conversation.ContextType.COLLABORATION,
        )

    if campaign_id:
        campaign = Campaign.objects.select_related(
            "advertiser__profile",
        ).filter(pk=campaign_id).first()
        if campaign is None:
            raise NotFound("The campaign context was not found.")
        actor_role = _role(actor)
        if actor_role == UserProfile.Role.CREATOR:
            if campaign.status != Campaign.Status.PUBLISHED:
                raise NotFound("The campaign context was not found.")
            if recipient_id and int(recipient_id) != campaign.advertiser_id:
                raise ValidationError(
                    {"recipient_id": "The campaign owner is the conversation advertiser."}
                )
            creator, advertiser = actor, campaign.advertiser
        elif actor_role == UserProfile.Role.ADVERTISER:
            if campaign.advertiser_id != actor.pk:
                raise NotFound("The campaign context was not found.")
            creator, advertiser = _resolve_parties(actor, recipient_id)
        else:
            raise PermissionDenied("Only Creators and Advertisers can use messaging.")
        return (
            creator,
            advertiser,
            campaign,
            None,
            Conversation.ContextType.CAMPAIGN,
        )

    creator, advertiser = _resolve_parties(actor, recipient_id)
    return creator, advertiser, None, None, Conversation.ContextType.GENERAL


def create_or_get_conversation(actor, payload):
    with transaction.atomic():
        creator, advertiser, campaign, collaboration, context_type = _conversation_context(
            actor,
            payload,
        )
        if not can_message(creator, advertiser):
            raise PermissionDenied(
                "An accepted connection or collaboration is required to start a conversation."
            )

        lookup = {
            "creator": creator,
            "advertiser": advertiser,
            "context_type": context_type,
        }
        if context_type == Conversation.ContextType.CAMPAIGN:
            lookup["campaign"] = campaign
        elif context_type == Conversation.ContextType.COLLABORATION:
            lookup["collaboration"] = collaboration

        existing = Conversation.objects.filter(**lookup).first()
        if existing:
            return existing, False

        conversation = Conversation(
            creator=creator,
            advertiser=advertiser,
            campaign=campaign,
            collaboration=collaboration,
            context_type=context_type,
        )
        conversation.full_clean(validate_unique=False, validate_constraints=False)
        try:
            with transaction.atomic():
                conversation.save()
                ConversationParticipant.objects.bulk_create(
                    [
                        ConversationParticipant(
                            conversation=conversation,
                            user=creator,
                        ),
                        ConversationParticipant(
                            conversation=conversation,
                            user=advertiser,
                        ),
                    ]
                )
        except IntegrityError:
            existing = Conversation.objects.filter(**lookup).first()
            if existing is None:
                raise
            return existing, False
        return conversation, True


def create_text_message(conversation, sender, client_message_id, body):
    with transaction.atomic():
        participants = list(
            ConversationParticipant.objects.select_for_update()
            .filter(conversation=conversation)
            .order_by("pk")
        )
        sender_participant = next(
            (participant for participant in participants if participant.user_id == sender.pk),
            None,
        )
        if sender_participant is None:
            raise NotFound("The conversation was not found.")

        creator = conversation.creator
        advertiser = conversation.advertiser
        if not can_message(creator, advertiser):
            raise PermissionDenied("Messaging is unavailable for this connection.")

        existing = Message.objects.filter(
            sender=sender,
            client_message_id=client_message_id,
        ).first()
        if existing:
            if existing.conversation_id != conversation.pk or existing.body != body:
                raise Conflict("This client message ID was already used for different content.")
            return existing, False

        message = Message(
            conversation=conversation,
            sender=sender,
            message_type=Message.MessageType.TEXT,
            body=body,
            client_message_id=client_message_id,
        )
        message.full_clean(validate_unique=False, validate_constraints=False)
        try:
            with transaction.atomic():
                message.save()
        except IntegrityError:
            existing = Message.objects.filter(
                sender=sender,
                client_message_id=client_message_id,
            ).first()
            if existing is None:
                raise
            if existing.conversation_id != conversation.pk or existing.body != body:
                raise Conflict(
                    "This client message ID was already used for different content."
                )
            return existing, False

        recipient_participant = next(
            (
                participant
                for participant in participants
                if participant.user_id != sender.pk
            ),
            None,
        )
        if recipient_participant is None:
            raise ValidationError("The conversation must have exactly two participants.")
        ConversationParticipant.objects.filter(pk=recipient_participant.pk).update(
            unread_count=F("unread_count") + 1,
        )
        Conversation.objects.filter(pk=conversation.pk).update(
            last_message_at=message.created_at,
            updated_at=timezone.now(),
        )
        create_notification(
            recipient_id=recipient_participant.user_id,
            actor=sender,
            event_type=ApplicationNotification.EventType.MESSAGE_RECEIVED,
            event_key=(
                f"message:{message.pk}:recipient:{recipient_participant.user_id}"
            ),
            title="New message",
            description="You received a new message.",
            related_entity_type=ApplicationNotification.RelatedEntityType.CONVERSATION,
            related_entity_id=conversation.pk,
        )
        return message, True


MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024

IMAGE_SIGNATURES = {
    "jpeg": (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    "png": (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
    "webp": (b"RIFF", "image/webp", ".webp"),
}

PDF_SIGNATURE = b"%PDF-"

VOICE_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
}


def _read_signature(uploaded_file, length=64):
    uploaded_file.seek(0)
    signature = uploaded_file.read(length)
    uploaded_file.seek(0)
    return signature


def validate_image_upload(uploaded_file):
    size = getattr(uploaded_file, "size", 0)
    if not size or size > MAX_ATTACHMENT_SIZE:
        raise ValidationError("The image must be between 1 byte and 10 MB.")

    name = (uploaded_file.name or "").lower()
    extension = os.path.splitext(name)[1]
    client_type = (getattr(uploaded_file, "content_type", "") or "").lower()
    signature = _read_signature(uploaded_file, 16)

    if extension == ".jpg" or extension == ".jpeg":
        kind = "jpeg"
    elif extension == ".png":
        kind = "png"
    elif extension == ".webp":
        kind = "webp"
    else:
        raise ValidationError("Only JPEG, PNG, and WebP images are supported.")

    expected_signature, expected_type, _ = IMAGE_SIGNATURES[kind]
    if not signature.startswith(expected_signature):
        raise ValidationError("The uploaded image has an invalid file signature.")
    uploaded_file.seek(0)
    if kind == "png":
        data = uploaded_file.read()
        uploaded_file.seek(0)
        if len(data) < 16 or not data.rstrip().endswith(b"IEND\xaeB`\x82"):
            raise ValidationError("The uploaded PNG is malformed or truncated.")
    elif kind == "jpeg":
        uploaded_file.seek(0)
        data = uploaded_file.read()
        uploaded_file.seek(0)
        if len(data) < 4 or not data.rstrip().endswith(b"\xff\xd9"):
            raise ValidationError("The uploaded JPEG is malformed or truncated.")
    else:
        uploaded_file.seek(0)
        data = uploaded_file.read(64)
        uploaded_file.seek(0)
        if len(data) < 12 or data[8:12] != b"WEBP":
            raise ValidationError("The uploaded image has an invalid file signature.")
        uploaded_file.seek(0, os.SEEK_END)
        file_size = uploaded_file.tell()
        uploaded_file.seek(0)
        if file_size < 20:
            raise ValidationError("The uploaded WebP is malformed or truncated.")
    if client_type != expected_type:
        raise ValidationError("The image MIME type does not match its content.")
    return expected_type, kind


def validate_pdf_upload(uploaded_file):
    size = getattr(uploaded_file, "size", 0)
    if not size or size > MAX_ATTACHMENT_SIZE:
        raise ValidationError("The PDF must be between 1 byte and 10 MB.")
    extension = os.path.splitext((uploaded_file.name or "").lower())[1]
    if extension != ".pdf":
        raise ValidationError("Only PDF attachments are supported.")
    if (getattr(uploaded_file, "content_type", "") or "").lower() != "application/pdf":
        raise ValidationError("The PDF MIME type does not match its content.")
    signature = _read_signature(uploaded_file, 5)
    if not signature.startswith(PDF_SIGNATURE):
        raise ValidationError("The uploaded PDF has an invalid file signature.")
    uploaded_file.seek(0, os.SEEK_END)
    file_size = uploaded_file.tell()
    uploaded_file.seek(max(0, file_size - 1024))
    tail = uploaded_file.read(1024)
    uploaded_file.seek(0)
    if b"%%EOF" not in tail:
        raise ValidationError("The uploaded PDF is incomplete.")
    return "application/pdf", "pdf"


def validate_voice_upload(uploaded_file):
    size = getattr(uploaded_file, "size", 0)
    if not size or size > MAX_ATTACHMENT_SIZE:
        raise ValidationError("The voice message must be between 1 byte and 10 MB.")
    client_type = (getattr(uploaded_file, "content_type", "") or "").lower()
    if client_type not in VOICE_TYPES:
        raise ValidationError("Unsupported voice message format.")
    signature = _read_signature(uploaded_file, 64)
    valid_signature = (
        signature.startswith(b"\x1a\x45\xdf\xa3")
        or signature.startswith(b"OggS")
        or (len(signature) >= 12 and signature.startswith(b"RIFF") and signature[8:12] == b"WAVE")
        or signature.startswith(b"ID3")
        or (len(signature) >= 12 and signature[4:8] == b"ftyp")
        or (len(signature) >= 2 and signature[0] == 0xff and signature[1] & 0xe0 == 0xe0)
    )
    if not valid_signature:
        raise ValidationError("The voice message has an invalid or malformed file signature.")
    return client_type


def _private_storage():
    return FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT, base_url=None)


def _safe_upload_display_name(uploaded_file, extension):
    name = os.path.basename((uploaded_file.name or "attachment").replace("\\", "/"))
    name = name.replace("\r", "").replace("\n", "").replace("/", "_")
    name = "".join(character for character in name if ord(character) >= 32)
    name = name.strip(". ") or ("attachment" + extension)
    return name[:255]


def create_media_message(conversation, sender, client_message_id, uploaded_file, message_type,
                         body="", duration_seconds=None):
    with transaction.atomic():
        participants = list(
            ConversationParticipant.objects.select_for_update()
            .filter(conversation=conversation)
            .order_by("pk")
        )
        if not any(participant.user_id == sender.pk for participant in participants):
            raise NotFound("The conversation was not found.")
        recipient_participant = next(
            (participant for participant in participants if participant.user_id != sender.pk),
            None,
        )
        if recipient_participant is None:
            raise ValidationError("The conversation must have exactly two participants.")
        creator = conversation.creator
        advertiser = conversation.advertiser
        if not can_message(creator, advertiser):
            raise PermissionDenied("Messaging is unavailable for this connection.")

        existing = Message.objects.filter(
            sender=sender,
            client_message_id=client_message_id,
        ).first()
        if existing:
            if existing.conversation_id != conversation.pk:
                raise Conflict("This client message ID was already used for another conversation.")
            if existing.message_type != message_type:
                raise Conflict("This client message ID was already used for different content.")
            return existing, False

        storage = _private_storage()
        extension = ".bin"
        if message_type == Message.MessageType.ATTACHMENT:
            content_type, kind = validate_attachment_upload(uploaded_file)
            extension = {"jpeg": ".jpg", "png": ".png", "webp": ".webp", "pdf": ".pdf"}[kind]
        else:
            content_type = validate_voice_upload(uploaded_file)
            extension = ".webm"
            if content_type in ("audio/ogg",):
                extension = ".ogg"
            elif content_type in ("audio/mp4",):
                extension = ".m4a"
            elif content_type in ("audio/mpeg",):
                extension = ".mp3"
            elif content_type in ("audio/wav", "audio/x-wav", "audio/wave"):
                extension = ".wav"

        storage_key = (
            f"messaging/messages/{conversation.pk}/{sender.pk}/"
            f"{uuid.uuid4().hex}{extension}"
        )
        saved_name = storage.save(storage_key, uploaded_file)
        try:
            message = Message(
                conversation=conversation,
                sender=sender,
                message_type=message_type,
                body=(body or "").strip(),
                client_message_id=client_message_id,
                metadata={
                    "attachment_kind": message_type.lower(),
                },
            )
            message.save()
            display_name = (
                "voice-message" + extension
                if message_type == Message.MessageType.VOICE
                else _safe_upload_display_name(uploaded_file, extension)
            )
            attachment = MessageAttachment(
                message=message,
                storage_key=saved_name,
                display_name=display_name,
                content_type=content_type,
                file_size=getattr(uploaded_file, "size", 0),
                duration_seconds=duration_seconds,
            )
            attachment.full_clean(validate_unique=False)
            attachment.save()
            message.full_clean(validate_unique=False, validate_constraints=False)
            create_notification(
                recipient_id=recipient_participant.user_id,
                actor=sender,
                event_type=ApplicationNotification.EventType.MESSAGE_RECEIVED,
                event_key=(
                    f"message:{message.pk}:recipient:{recipient_participant.user_id}"
                ),
                title="New message",
                description="You received a new message.",
                related_entity_type=(
                    ApplicationNotification.RelatedEntityType.CONVERSATION
                ),
                related_entity_id=conversation.pk,
            )
            ConversationParticipant.objects.filter(pk=recipient_participant.pk).update(
                unread_count=F("unread_count") + 1,
            )
            Conversation.objects.filter(pk=conversation.pk).update(
                last_message_at=message.created_at,
                updated_at=timezone.now(),
            )
        except Exception:
            try:
                storage.delete(saved_name)
            except Exception:
                pass
            raise

        return message, True


def validate_attachment_upload(uploaded_file):
    extension = os.path.splitext((uploaded_file.name or "").lower())[1]
    if extension == ".pdf":
        return validate_pdf_upload(uploaded_file)
    return validate_image_upload(uploaded_file)


def mark_conversation_read(conversation, user, message_id):
    with transaction.atomic():
        participant = get_object_or_404(
            ConversationParticipant.objects.select_for_update(),
            conversation=conversation,
            user=user,
        )
        message = get_object_or_404(
            Message,
            pk=message_id,
            conversation=conversation,
        )

        previous = participant.last_read_message
        if previous is None or (message.created_at, message.pk) > (
            previous.created_at,
            previous.pk,
        ):
            participant.last_read_message = message
            participant.last_read_at = timezone.now()
            participant.unread_count = (
                Message.objects.filter(conversation=conversation)
                .exclude(sender=user)
                .filter(
                    Q(created_at__gt=message.created_at)
                    | Q(created_at=message.created_at, pk__gt=message.pk)
                )
                .count()
            )
            participant.save(
                update_fields=("last_read_message", "last_read_at", "unread_count")
            )
        return participant
