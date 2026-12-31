from django.urls import path

from .views import (
    ConversationAttachmentDeliveryView,
    ConversationAttachmentUploadView,
    ConversationDetailView,
    ConversationListCreateView,
    ConversationMessagesView,
    ConversationReadView,
    ConversationVoiceUploadView,
)

urlpatterns = [
    path("conversations/", ConversationListCreateView.as_view(), name="conversation-list"),
    path(
        "conversations/<int:conversation_id>/",
        ConversationDetailView.as_view(),
        name="conversation-detail",
    ),
    path(
        "conversations/<int:conversation_id>/messages/",
        ConversationMessagesView.as_view(),
        name="conversation-messages",
    ),
    path(
        "conversations/<int:conversation_id>/read/",
        ConversationReadView.as_view(),
        name="conversation-read",
    ),
    path(
        "conversations/<int:conversation_id>/attachments/",
        ConversationAttachmentUploadView.as_view(),
        name="conversation-attachment-upload",
    ),
    path(
        "conversations/<int:conversation_id>/voice/",
        ConversationVoiceUploadView.as_view(),
        name="conversation-voice-upload",
    ),
    path(
        "conversations/<int:conversation_id>/attachments/<int:attachment_id>/",
        ConversationAttachmentDeliveryView.as_view(),
        name="conversation-attachment-delivery",
    ),
]
