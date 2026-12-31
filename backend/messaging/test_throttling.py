from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory

from .views import (
    ConversationAttachmentUploadView,
    ConversationListCreateView,
    ConversationMessagesView,
)


class MessagingThrottleTests(SimpleTestCase):
    def throttles_for(self, view_class, method):
        view = view_class()
        request = APIRequestFactory().generic(method, "/api/messaging/")
        view.request = view.initialize_request(request)
        return view.get_throttles()

    def test_message_polling_is_not_throttled_but_sending_is(self):
        self.assertEqual(self.throttles_for(ConversationMessagesView, "GET"), [])
        throttles = self.throttles_for(ConversationMessagesView, "POST")
        self.assertEqual(len(throttles), 1)
        self.assertEqual(throttles[0].__class__.__name__, "ScopedRateThrottle")

    def test_conversation_creation_and_attachments_are_throttled(self):
        self.assertEqual(len(self.throttles_for(ConversationListCreateView, "POST")), 1)
        self.assertEqual(len(self.throttles_for(ConversationAttachmentUploadView, "POST")), 1)
