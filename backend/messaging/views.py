from django.core import signing
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import OuterRef, Q, Subquery, Value
from django.db.models.functions import Coalesce
from django.core.files.storage import FileSystemStorage
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_datetime
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Conversation, ConversationParticipant, Message, MessageAttachment
from .permissions import IsConversationParticipant
from .serializers import (
    ConversationCreateSerializer,
    ConversationSerializer,
    MessageAttachmentUploadSerializer,
    MessageCreateSerializer,
    MessageSerializer,
    VoiceUploadSerializer,
)
from .services import (
    create_media_message,
    create_or_get_conversation,
    create_text_message,
    mark_conversation_read,
)


MESSAGE_CURSOR_SALT = "messaging.message.cursor.v1"


def _conversation_queryset(user):
    participant = ConversationParticipant.objects.filter(
        conversation_id=OuterRef("pk"),
        user=user,
    )
    latest_message = Message.objects.filter(
        conversation_id=OuterRef("pk"),
    ).order_by("-created_at", "-pk")
    return (
        Conversation.objects.filter(participants__user=user)
        .select_related(
            "creator__profile",
            "advertiser__profile",
            "campaign",
            "collaboration",
        )
        .annotate(
            unread_count=Coalesce(
                Subquery(participant.values("unread_count")[:1]),
                Value(0),
            ),
            latest_message_type=Subquery(latest_message.values("message_type")[:1]),
            latest_message_body=Subquery(latest_message.values("body")[:1]),
        )
        .distinct()
    )


class ConversationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class WriteThrottledAPIView(APIView):
    throttle_classes = (ScopedRateThrottle,)

    def get_throttles(self):
        if self.request.method not in {"POST", "PUT", "PATCH", "DELETE"}:
            return []
        return super().get_throttles()


class ParticipantScopedAPIView(WriteThrottledAPIView):
    permission_classes = (IsAuthenticated, IsConversationParticipant)
    throttle_scope = "messaging_write"

    def get_conversation(self, request, conversation_id):
        conversation = get_object_or_404(
            _conversation_queryset(request.user),
            pk=conversation_id,
        )
        self.check_object_permissions(request, conversation)
        return conversation


class ConversationListCreateView(WriteThrottledAPIView):
    permission_classes = (IsAuthenticated,)
    pagination_class = ConversationPagination
    throttle_scope = "conversation_create"

    def get(self, request):
        queryset = _conversation_queryset(request.user).order_by(
            Coalesce("last_message_at", "created_at").desc(),
            "-pk",
        )
        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = ConversationSerializer(
            page,
            many=True,
            context={"request": request},
        )
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = ConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        conversation, created = create_or_get_conversation(
            request.user,
            serializer.validated_data,
        )
        conversation = _conversation_queryset(request.user).get(pk=conversation.pk)
        response_serializer = ConversationSerializer(
            conversation,
            context={"request": request},
        )
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationDetailView(ParticipantScopedAPIView):
    def get(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        return Response(
            ConversationSerializer(
                conversation,
                context={"request": request},
            ).data
        )


class ConversationMessagesView(ParticipantScopedAPIView):
    def get(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        page_size_value = request.query_params.get("page_size", "50")
        try:
            page_size = int(page_size_value)
        except (TypeError, ValueError):
            raise ValidationError({"page_size": "Enter a whole number from 1 to 50."})
        if not 1 <= page_size <= 50:
            raise ValidationError({"page_size": "Enter a whole number from 1 to 50."})

        queryset = Message.objects.filter(conversation=conversation).select_related(
            "sender__profile",
        ).prefetch_related("attachments")
        after_id_value = request.query_params.get("after_id")
        if after_id_value:
            try:
                after_id = int(after_id_value)
                if after_id < 1:
                    raise ValueError
                after_message = get_object_or_404(
                    Message,
                    pk=after_id,
                    conversation=conversation,
                )
            except (TypeError, ValueError, Http404):
                raise ValidationError({"after_id": "The message cursor is invalid."})
            queryset = queryset.filter(
                Q(created_at__gt=after_message.created_at)
                | Q(created_at=after_message.created_at, pk__gt=after_message.pk)
            )
        cursor = request.query_params.get("before")
        if cursor:
            try:
                cursor_data = signing.loads(cursor, salt=MESSAGE_CURSOR_SALT)
                if not isinstance(cursor_data, dict):
                    raise ValueError
                if (
                    not isinstance(cursor_data.get("conversation_id"), int)
                    or cursor_data["conversation_id"] != conversation.pk
                ):
                    raise ValueError
                cursor_time = parse_datetime(cursor_data["created_at"])
                cursor_id = cursor_data["id"]
                if (
                    cursor_time is None
                    or not isinstance(cursor_id, int)
                    or isinstance(cursor_id, bool)
                    or cursor_id < 1
                ):
                    raise ValueError
            except (signing.BadSignature, KeyError, TypeError, ValueError):
                raise ValidationError({"before": "The message cursor is invalid."})
            queryset = queryset.filter(
                Q(created_at__lt=cursor_time)
                | Q(created_at=cursor_time, pk__lt=cursor_id)
            )

        page = list(queryset.order_by("-created_at", "-pk")[: page_size + 1])
        has_more = len(page) > page_size
        messages = page[:page_size]
        next_cursor = None
        if has_more and messages:
            oldest = messages[-1]
            next_cursor = signing.dumps(
                {
                    "conversation_id": conversation.pk,
                    "created_at": oldest.created_at.isoformat(),
                    "id": oldest.pk,
                },
                salt=MESSAGE_CURSOR_SALT,
                compress=True,
            )
        return Response(
            {
                "results": MessageSerializer(
                    messages,
                    many=True,
                    context={"request": request},
                ).data,
                "next_cursor": next_cursor,
            }
        )

    def post(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            message, created = create_text_message(
                conversation,
                request.user,
                serializer.validated_data["client_message_id"],
                serializer.validated_data["body"],
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            raise ValidationError(detail)
        message = Message.objects.select_related("sender__profile").prefetch_related(
            "attachments",
        ).get(pk=message.pk)
        return Response(
            MessageSerializer(message, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

class ConversationAttachmentUploadView(ParticipantScopedAPIView):
    throttle_scope = "messaging_attachment"

    def post(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        serializer = MessageAttachmentUploadSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)
        try:
            message, created = create_media_message(
                conversation,
                request.user,
                serializer.validated_data["client_message_id"],
                serializer.validated_data["file"],
                Message.MessageType.ATTACHMENT,
                body=serializer.validated_data.get("body", ""),
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            raise ValidationError(detail)
        message = (
            Message.objects.select_related("sender__profile")
            .prefetch_related("attachments")
            .get(pk=message.pk)
        )
        return Response(
            MessageSerializer(message, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationVoiceUploadView(ParticipantScopedAPIView):
    throttle_scope = "messaging_attachment"

    def post(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        serializer = VoiceUploadSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)
        try:
            message, created = create_media_message(
                conversation,
                request.user,
                serializer.validated_data["client_message_id"],
                serializer.validated_data["file"],
                Message.MessageType.VOICE,
                duration_seconds=serializer.validated_data.get("duration_seconds"),
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            raise ValidationError(detail)
        message = (
            Message.objects.select_related("sender__profile")
            .prefetch_related("attachments")
            .get(pk=message.pk)
        )
        return Response(
            MessageSerializer(message, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationAttachmentDeliveryView(ParticipantScopedAPIView):
    def get(self, request, conversation_id, attachment_id):
        conversation = self.get_conversation(request, conversation_id)
        attachment = get_object_or_404(
            MessageAttachment.objects.select_related("message"),
            pk=attachment_id,
            message__conversation=conversation,
        )
        storage = FileSystemStorage(
            location=settings.PRIVATE_MEDIA_ROOT,
            base_url=None,
        )
        try:
            file_handle = storage.open(attachment.storage_key, "rb")
        except (FileNotFoundError, OSError):
            raise Http404

        safe_name = (
            attachment.display_name.replace("\\", "_")
            .replace('"', "_")
            .replace("\r", "")
            .replace("\n", "")
        )
        safe_name = safe_name[:255] or "attachment"
        disposition = "inline" if attachment.content_type != "application/pdf" else "attachment"
        response = FileResponse(
            file_handle,
            content_type=attachment.content_type,
            as_attachment=(disposition == "attachment"),
            filename=safe_name,
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        if attachment.content_type == "application/pdf":
            response["Content-Security-Policy"] = "sandbox"
        elif attachment.content_type.startswith("image/"):
            response["Content-Security-Policy"] = "default-src 'none'"
        else:
            response["Content-Security-Policy"] = "default-src 'none'"
        return response


class ReadCursorSerializer(serializers.Serializer):
    message_id = serializers.IntegerField(min_value=1)


class ConversationReadView(ParticipantScopedAPIView):
    throttle_scope = "messaging_read"

    def post(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        serializer = ReadCursorSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        participant = mark_conversation_read(
            conversation,
            request.user,
            serializer.validated_data["message_id"],
        )
        return Response(
            {
                "last_read_at": participant.last_read_at,
                "last_read_message_id": participant.last_read_message_id,
                "unread_count": participant.unread_count,
            }
        )
