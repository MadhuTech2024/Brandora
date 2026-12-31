from django.test import TestCase, TransactionTestCase
from concurrent.futures import ThreadPoolExecutor
import threading
import uuid
from unittest.mock import patch
from datetime import date, timedelta
from unittest import skipUnless

from django.contrib.auth.models import User
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import close_old_connections, connection
from django.db.models import Q
from django.test import override_settings
import tempfile
from rest_framework import status
from rest_framework.test import APITransactionTestCase

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest
from connections.models import Connection

from .models import Conversation, ConversationParticipant, Message, MessageAttachment
from .services import (
    create_or_get_conversation,
    create_text_message,
    mark_conversation_read,
)
from .views import MESSAGE_CURSOR_SALT


class MessagingAPITests(APITransactionTestCase):
    def setUp(self):
        self.creator = self.make_user("creator", UserProfile.Role.CREATOR)
        self.other_creator = self.make_user("other-creator", UserProfile.Role.CREATOR)
        self.advertiser = self.make_user("advertiser", UserProfile.Role.ADVERTISER)
        self.other_advertiser = self.make_user(
            "other-advertiser",
            UserProfile.Role.ADVERTISER,
        )
        self.admin = self.make_user("admin", UserProfile.Role.ADMIN)
        self.campaign = self.make_campaign(self.advertiser)
        self.connection = self.make_connection(self.creator, self.advertiser)

    def make_user(self, username, role):
        user = User.objects.create_user(
            username=username,
            email=f"{username}@example.test",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            visibility=UserProfile.Visibility.PRIVATE,
            creator_display_name=f"{username} creator",
            organization_name=f"{username} brand",
        )
        return user

    def make_campaign(self, advertiser, status_value=Campaign.Status.PUBLISHED):
        today = date.today()
        return Campaign.objects.create(
            advertiser=advertiser,
            title=f"{advertiser.username} campaign",
            description="Campaign description",
            objective="Awareness",
            category="Lifestyle",
            target_audience="Adults",
            platforms=["Instagram"],
            budget="500.00",
            start_date=today,
            end_date=today + timedelta(days=30),
            status=status_value,
        )

    def make_connection(self, creator, advertiser, status_value=Connection.Status.ACCEPTED):
        return Connection.objects.create(
            requester=creator,
            recipient=advertiser,
            status=status_value,
        )

    def make_collaboration(
        self,
        creator=None,
        advertiser=None,
        campaign=None,
        status_value=CollaborationRequest.Status.ACCEPTED,
    ):
        return CollaborationRequest.objects.create(
            creator=creator or self.creator,
            advertiser=advertiser or self.advertiser,
            campaign=campaign or self.campaign,
            proposed_deliverables="One short video",
            status=status_value,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def create_conversation(self, data=None, user=None):
        self.authenticate(user or self.creator)
        response = self.client.post(
            "/api/messaging/conversations/",
            data or {"recipient_id": self.advertiser.pk},
            format="json",
        )
        self.assertIn(response.status_code, (status.HTTP_200_OK, status.HTTP_201_CREATED))
        return response

    def send_message(self, conversation_id, sender, body, client_message_id=None):
        self.authenticate(sender)
        return self.client.post(
            f"/api/messaging/conversations/{conversation_id}/messages/",
            {
                "body": body,
                "client_message_id": str(client_message_id or uuid.uuid4()),
            },
            format="json",
        )

    def send_attachment(self, conversation_id, sender, uploaded_file):
        self.authenticate(sender)
        return self.client.post(
            f"/api/messaging/conversations/{conversation_id}/attachments/",
            {
                "file": uploaded_file,
                "client_message_id": str(uuid.uuid4()),
            },
            format="multipart",
        )

    def test_accepted_connection_creates_exactly_two_participants(self):
        response = self.create_conversation()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        conversation = Conversation.objects.get(pk=response.data["id"])
        self.assertSetEqual(
            set(conversation.participants.values_list("user_id", flat=True)),
            {self.creator.pk, self.advertiser.pk},
        )

    def test_participant_membership_cannot_include_a_third_user(self):
        conversation = self.create_conversation()

        with self.assertRaises(DjangoValidationError):
            ConversationParticipant.objects.create(
                conversation_id=conversation.data["id"],
                user=self.other_creator,
            )

    def test_accepted_collaboration_can_create_conversation_without_connection(self):
        self.connection.delete()
        collaboration = self.make_collaboration()

        response = self.create_conversation(
            {"collaboration_id": collaboration.pk},
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            Conversation.objects.get(pk=response.data["id"]).context_type,
            Conversation.ContextType.COLLABORATION,
        )

    def test_creation_is_rejected_without_eligibility(self):
        self.authenticate(self.other_creator)

        response = self.client.post(
            "/api/messaging/conversations/",
            {"recipient_id": self.other_advertiser.pk},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Conversation.objects.count(), 0)

    def test_duplicate_general_conversation_returns_existing_record(self):
        first = self.create_conversation()
        second = self.create_conversation()

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(Conversation.objects.count(), 1)

    def test_campaign_context_is_created_once(self):
        data = {"campaign_id": self.campaign.pk}
        first = self.create_conversation(data)
        second = self.create_conversation(data)

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(
            Conversation.objects.get(pk=first.data["id"]).context_type,
            Conversation.ContextType.CAMPAIGN,
        )

    def test_collaboration_context_is_created_once(self):
        collaboration = self.make_collaboration()
        data = {"collaboration_id": collaboration.pk}

        first = self.create_conversation(data)
        second = self.create_conversation(data)

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["id"], second.data["id"])

    def test_campaign_owner_and_recipient_roles_are_validated(self):
        self.authenticate(self.other_advertiser)

        response = self.client.post(
            "/api/messaging/conversations/",
            {
                "campaign_id": self.campaign.pk,
                "recipient_id": self.creator.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_collaboration_must_belong_to_requesting_participant(self):
        collaboration = self.make_collaboration(creator=self.other_creator)
        self.authenticate(self.creator)

        response = self.client.post(
            "/api/messaging/conversations/",
            {"collaboration_id": collaboration.pk},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_collaboration_campaign_owner_must_match_advertiser(self):
        other_campaign = self.make_campaign(self.other_advertiser)
        collaboration = self.make_collaboration(campaign=other_campaign)
        self.authenticate(self.creator)

        response = self.client.post(
            "/api/messaging/conversations/",
            {"collaboration_id": collaboration.pk},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_anonymous_messaging_requests_are_denied(self):
        response = self.client.get("/api/messaging/conversations/")

        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_nonparticipant_cannot_view_messages_or_mark_read(self):
        conversation_response = self.create_conversation()
        conversation_id = conversation_response.data["id"]
        message = self.send_message(conversation_id, self.creator, "Hello")
        self.assertEqual(message.status_code, status.HTTP_201_CREATED)
        self.authenticate(self.other_creator)

        detail = self.client.get(f"/api/messaging/conversations/{conversation_id}/")
        messages = self.client.get(
            f"/api/messaging/conversations/{conversation_id}/messages/",
        )
        read = self.client.post(
            f"/api/messaging/conversations/{conversation_id}/read/",
            {"message_id": message.data["id"]},
            format="json",
        )

        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(messages.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(read.status_code, status.HTTP_404_NOT_FOUND)

    def test_admin_has_no_automatic_conversation_access(self):
        conversation = self.create_conversation()
        self.authenticate(self.admin)

        listing = self.client.get("/api/messaging/conversations/")
        detail = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/",
        )

        self.assertEqual(listing.data["count"], 0)
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_sender_is_derived_from_authenticated_user(self):
        conversation = self.create_conversation()
        self.authenticate(self.creator)

        response = self.client.post(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {
                "body": "Hello",
                "client_message_id": str(uuid.uuid4()),
                "sender_id": self.advertiser.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["sender_id"], self.creator.pk)

    def test_advertiser_can_reply_and_creator_receives_unread_count(self):
        conversation = self.create_conversation()
        conversation_id = conversation.data["id"]
        first = self.send_message(conversation_id, self.creator, "Hello")
        reply = self.send_message(conversation_id, self.advertiser, "Thanks")

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reply.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reply.data["sender_id"], self.advertiser.pk)
        self.assertEqual(
            ConversationParticipant.objects.get(
                conversation_id=conversation_id,
                user=self.creator,
            ).unread_count,
            1,
        )

    def test_empty_whitespace_and_overlong_messages_are_rejected(self):
        conversation = self.create_conversation()
        conversation_id = conversation.data["id"]

        empty = self.send_message(conversation_id, self.creator, "")
        whitespace = self.send_message(conversation_id, self.creator, "   ")
        too_long = self.send_message(conversation_id, self.creator, "x" * 4001)

        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(whitespace.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(too_long.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_message_length_limit_is_inclusive(self):
        conversation = self.create_conversation()

        response = self.send_message(
            conversation.data["id"],
            self.creator,
            "x" * 4000,
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(response.data["body"]), 4000)

    def test_saved_messages_cannot_be_edited_or_deleted(self):
        conversation = self.create_conversation()
        response = self.send_message(conversation.data["id"], self.creator, "Immutable")
        message = Message.objects.get(pk=response.data["id"])
        message.body = "Edited"

        with self.assertRaises(DjangoValidationError):
            message.save()
        with self.assertRaises(DjangoValidationError):
            message.delete()

    def test_idempotent_retry_does_not_duplicate_message_or_unread_count(self):
        conversation = self.create_conversation()
        client_message_id = uuid.uuid4()

        first = self.send_message(
            conversation.data["id"],
            self.creator,
            "Hello",
            client_message_id,
        )
        retry = self.send_message(
            conversation.data["id"],
            self.creator,
            "Hello",
            client_message_id,
        )

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(retry.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["id"], retry.data["id"])
        self.assertEqual(Message.objects.count(), 1)
        self.assertEqual(
            ConversationParticipant.objects.get(
                conversation_id=conversation.data["id"],
                user=self.advertiser,
            ).unread_count,
            1,
        )

    def test_reusing_idempotency_uuid_with_different_content_conflicts(self):
        conversation = self.create_conversation()
        client_message_id = uuid.uuid4()
        self.send_message(
            conversation.data["id"],
            self.creator,
            "First",
            client_message_id,
        )

        response = self.send_message(
            conversation.data["id"],
            self.creator,
            "Different",
            client_message_id,
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Message.objects.count(), 1)

    def test_same_uuid_can_be_used_by_different_senders(self):
        conversation = self.create_conversation()
        client_message_id = uuid.uuid4()

        creator_message = self.send_message(
            conversation.data["id"],
            self.creator,
            "Creator",
            client_message_id,
        )
        advertiser_message = self.send_message(
            conversation.data["id"],
            self.advertiser,
            "Advertiser",
            client_message_id,
        )

        self.assertEqual(creator_message.status_code, status.HTTP_201_CREATED)
        self.assertEqual(advertiser_message.status_code, status.HTTP_201_CREATED)
        self.assertNotEqual(creator_message.data["id"], advertiser_message.data["id"])
        self.assertEqual(Message.objects.count(), 2)

    def test_valid_image_attachment_upload_and_delivery(self):
        conversation = self.create_conversation()
        png = b"\x89PNG\r\n\x1a\n" + (b"\x00" * 32) + b"IEND\xaeB`\x82"
        uploaded = SimpleUploadedFile(
            "photo.png",
            png,
            content_type="image/png",
        )

        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                self.authenticate(self.creator)
                response = self.client.post(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/",
                    {
                        "file": uploaded,
                        "client_message_id": str(uuid.uuid4()),
                    },
                    format="multipart",
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                attachment = MessageAttachment.objects.get(
                    message_id=response.data["id"],
                )
                delivery = self.client.get(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/{attachment.pk}/",
                )
                self.assertEqual(delivery.status_code, status.HTTP_200_OK)
                self.assertEqual(delivery["X-Content-Type-Options"], "nosniff")
                self.assertEqual(delivery["Content-Type"], "image/png")
                delivery.close()

    def test_valid_pdf_attachment_upload(self):
        conversation = self.create_conversation()
        pdf = SimpleUploadedFile(
            "brief.pdf",
            b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF",
            content_type="application/pdf",
        )
        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                self.authenticate(self.creator)
                response = self.client.post(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/",
                    {
                        "file": pdf,
                        "client_message_id": str(uuid.uuid4()),
                    },
                    format="multipart",
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.data["attachments"][0]["content_type"], "application/pdf")

    def test_invalid_attachment_signature_mime_extension_and_size_are_rejected(self):
        conversation = self.create_conversation()
        invalid_files = (
            SimpleUploadedFile("fake.png", b"<html>", content_type="image/png"),
            SimpleUploadedFile("photo.png", b"\x89PNG\r\n\x1a\nfake", content_type="text/html"),
            SimpleUploadedFile("script.svg", b"<svg/>", content_type="image/svg+xml"),
            SimpleUploadedFile("large.jpg", b"\xff\xd8\xff" + (b"x" * (10 * 1024 * 1024)), content_type="image/jpeg"),
        )

        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                for uploaded in invalid_files:
                    with self.subTest(name=uploaded.name):
                        self.authenticate(self.creator)
                        response = self.client.post(
                            f"/api/messaging/conversations/{conversation.data['id']}/attachments/",
                            {
                                "file": uploaded,
                                "client_message_id": str(uuid.uuid4()),
                            },
                            format="multipart",
                        )
                        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                        self.assertEqual(Message.objects.count(), 0)

    def test_attachment_delivery_is_participant_scoped(self):
        conversation = self.create_conversation()
        png = SimpleUploadedFile(
            "photo.png",
            b"\x89PNG\r\n\x1a\n" + (b"\x00" * 32) + b"IEND\xaeB`\x82",
            content_type="image/png",
        )
        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                response = self.send_attachment(conversation.data["id"], self.creator, png)
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                attachment = MessageAttachment.objects.get(message_id=response.data["id"])
                self.authenticate(self.other_creator)
                denied = self.client.get(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/{attachment.pk}/",
                )
                self.assertEqual(denied.status_code, status.HTTP_404_NOT_FOUND)

    def test_valid_voice_upload_and_delivery(self):
        conversation = self.create_conversation()
        voice = SimpleUploadedFile(
            "voice.webm",
            b"\x1a\x45\xdf\xa3" + (b"\x00" * 32),
            content_type="audio/webm",
        )
        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                self.authenticate(self.creator)
                response = self.client.post(
                    f"/api/messaging/conversations/{conversation.data['id']}/voice/",
                    {
                        "file": voice,
                        "client_message_id": str(uuid.uuid4()),
                        "duration_seconds": "60",
                    },
                    format="multipart",
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.data["message_type"], "VOICE")
                attachment = MessageAttachment.objects.get(message_id=response.data["id"])
                delivery = self.client.get(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/{attachment.pk}/",
                )
                self.assertEqual(delivery.status_code, status.HTTP_200_OK)
                self.assertEqual(delivery["X-Content-Type-Options"], "nosniff")
                delivery.close()

    def test_invalid_voice_duration_format_and_size_are_rejected(self):
        conversation = self.create_conversation()
        invalid_duration = SimpleUploadedFile(
            "voice.webm",
            b"\x1a\x45\xdf\xa3" + (b"\x00" * 32),
            content_type="audio/webm",
        )
        unsupported = SimpleUploadedFile(
            "voice.bin",
            b"\x00\x00\x00\x00",
            content_type="application/octet-stream",
        )
        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                self.authenticate(self.creator)
                response = self.client.post(
                    f"/api/messaging/conversations/{conversation.data['id']}/voice/",
                    {
                        "file": invalid_duration,
                        "client_message_id": str(uuid.uuid4()),
                        "duration_seconds": "121",
                    },
                    format="multipart",
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                response = self.client.post(
                    f"/api/messaging/conversations/{conversation.data['id']}/voice/",
                    {
                        "file": unsupported,
                        "client_message_id": str(uuid.uuid4()),
                        "duration_seconds": "10",
                    },
                    format="multipart",
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_connection_cancellation_disables_new_messages(self):
        conversation = self.create_conversation()
        self.connection.status = Connection.Status.CANCELLED
        self.connection.save(update_fields=("status",))

        response = self.send_message(
            conversation.data["id"],
            self.creator,
            "After disconnect",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Message.objects.count(), 0)

    def test_active_collaboration_allows_messages_after_connection_cancellation(self):
        collaboration = self.make_collaboration()
        conversation = self.create_conversation({"collaboration_id": collaboration.pk})
        self.connection.status = Connection.Status.CANCELLED
        self.connection.save(update_fields=("status",))

        response = self.send_message(
            conversation.data["id"],
            self.creator,
            "During collaboration",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_unread_counts_are_per_participant_and_read_cursor_is_stable(self):
        conversation = self.create_conversation()
        conversation_id = conversation.data["id"]
        first = self.send_message(conversation_id, self.creator, "First")
        second = self.send_message(conversation_id, self.creator, "Second")
        creator_membership = ConversationParticipant.objects.get(
            conversation_id=conversation_id,
            user=self.creator,
        )
        advertiser_membership = ConversationParticipant.objects.get(
            conversation_id=conversation_id,
            user=self.advertiser,
        )
        self.assertEqual(creator_membership.unread_count, 0)
        self.assertEqual(advertiser_membership.unread_count, 2)

        self.authenticate(self.advertiser)
        read_first = self.client.post(
            f"/api/messaging/conversations/{conversation_id}/read/",
            {"message_id": first.data["id"]},
            format="json",
        )
        self.assertEqual(read_first.status_code, status.HTTP_200_OK)
        self.assertEqual(read_first.data["unread_count"], 1)

        read_second = self.client.post(
            f"/api/messaging/conversations/{conversation_id}/read/",
            {"message_id": second.data["id"]},
            format="json",
        )
        self.assertEqual(read_second.status_code, status.HTTP_200_OK)
        self.assertEqual(read_second.data["unread_count"], 0)
        self.assertIsNotNone(read_second.data["last_read_at"])
        self.assertIsNone(
            ConversationParticipant.objects.get(
                conversation_id=conversation_id,
                user=self.creator,
            ).last_read_at
        )

    def test_read_cursor_rejects_message_from_another_conversation(self):
        first = self.create_conversation()
        self.make_connection(self.creator, self.other_advertiser)
        second = self.create_conversation(
            {"recipient_id": self.other_advertiser.pk},
            user=self.creator,
        )
        first_message = self.send_message(first.data["id"], self.creator, "Hello")
        second_before = ConversationParticipant.objects.get(
            conversation_id=second.data["id"],
            user=self.creator,
        )
        self.authenticate(self.creator)

        response = self.client.post(
            f"/api/messaging/conversations/{second.data['id']}/read/",
            {"message_id": first_message.data["id"]},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        second_after = ConversationParticipant.objects.get(
            conversation_id=second.data["id"],
            user=self.creator,
        )
        self.assertIsNone(second_after.last_read_message)
        self.assertIsNone(second_after.last_read_at)
        self.assertEqual(second_after.unread_count, 0)

    def test_message_history_uses_stable_cursor_pagination(self):
        conversation = self.create_conversation()
        conversation_id = conversation.data["id"]
        sent = [
            self.send_message(conversation_id, self.creator, f"Message {index}")
            for index in range(7)
        ]
        self.authenticate(self.advertiser)

        traversal_ids = []
        cursor = None
        while True:
            params = {"page_size": "2"}
            if cursor:
                params["before"] = cursor
            page = self.client.get(
                f"/api/messaging/conversations/{conversation_id}/messages/",
                params,
            )
            self.assertEqual(page.status_code, status.HTTP_200_OK)
            traversal_ids.extend(item["id"] for item in page.data["results"])
            cursor = page.data["next_cursor"]
            if cursor is None:
                break

        expected_ids = list(
            Message.objects.filter(conversation_id=conversation_id)
            .order_by("-created_at", "-pk")
            .values_list("pk", flat=True)
        )
        self.assertEqual(traversal_ids, expected_ids)
        self.assertEqual(len(traversal_ids), len(set(traversal_ids)))
        self.assertEqual(len(sent), 7)

    def test_cursor_is_valid_in_original_conversation(self):
        conversation = self.create_conversation()
        for index in range(3):
            self.send_message(conversation.data["id"], self.creator, f"Message {index}")

        first = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {"page_size": "1"},
        )
        response = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {"page_size": "1", "before": first.data["next_cursor"]},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 1)

    def test_cursor_reuse_in_another_conversation_is_rejected(self):
        first = self.create_conversation()
        self.send_message(first.data["id"], self.creator, "First conversation")
        self.send_message(first.data["id"], self.creator, "First conversation 2")
        first_page = self.client.get(
            f"/api/messaging/conversations/{first.data['id']}/messages/",
            {"page_size": "1"},
        )

        self.make_connection(self.creator, self.other_advertiser)
        second = self.create_conversation(
            {"recipient_id": self.other_advertiser.pk},
            user=self.creator,
        )
        response = self.client.get(
            f"/api/messaging/conversations/{second.data['id']}/messages/",
            {"page_size": "1", "before": first_page.data["next_cursor"]},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_tampered_cursor_is_rejected(self):
        conversation = self.create_conversation()
        self.send_message(conversation.data["id"], self.creator, "Hello")
        page = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {"page_size": "1"},
        )
        if page.data["next_cursor"] is None:
            cursor = signing.dumps(
                {
                    "conversation_id": conversation.data["id"],
                    "created_at": "2026-01-01T00:00:00Z",
                    "id": 1,
                },
                salt=MESSAGE_CURSOR_SALT,
                compress=True,
            )
        else:
            cursor = page.data["next_cursor"]

        tampered = f"{cursor[:-1]}{'A' if cursor[-1] != 'A' else 'B'}"
        response = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {"before": tampered},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_malformed_cursor_is_rejected(self):
        conversation = self.create_conversation()

        response = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {"before": "not-a-signed-cursor"},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_cursor_timestamp_and_message_id_are_rejected(self):
        conversation = self.create_conversation()
        invalid_payloads = (
            {
                "conversation_id": conversation.data["id"],
                "created_at": "not-a-timestamp",
                "id": 1,
            },
            {
                "conversation_id": conversation.data["id"],
                "created_at": "2026-01-01T00:00:00Z",
                "id": 0,
            },
            {
                "conversation_id": conversation.data["id"],
                "created_at": "2026-01-01T00:00:00Z",
                "id": "not-an-integer",
            },
        )

        for payload in invalid_payloads:
            cursor = signing.dumps(payload, salt=MESSAGE_CURSOR_SALT, compress=True)
            with self.subTest(payload=payload):
                response = self.client.get(
                    f"/api/messaging/conversations/{conversation.data['id']}/messages/",
                    {"before": cursor},
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pending_and_rejected_connections_cannot_initiate_conversations(self):
        for connection_status in (
            Connection.Status.PENDING,
            Connection.Status.REJECTED,
        ):
            with self.subTest(connection_status=connection_status):
                self.connection.status = connection_status
                self.connection.save(update_fields=("status",))
                self.authenticate(self.creator)
                response = self.client.post(
                    "/api/messaging/conversations/",
                    {"recipient_id": self.advertiser.pk},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pending_and_rejected_collaborations_do_not_permit_messaging(self):
        self.connection.delete()
        for collaboration_status in (
            CollaborationRequest.Status.PENDING,
            CollaborationRequest.Status.REJECTED,
        ):
            with self.subTest(collaboration_status=collaboration_status):
                collaboration = self.make_collaboration(status_value=collaboration_status)
                self.authenticate(self.creator)
                response = self.client.post(
                    "/api/messaging/conversations/",
                    {"collaboration_id": collaboration.pk},
                    format="json",
                )
                self.assertIn(
                    response.status_code,
                    (
                        status.HTTP_403_FORBIDDEN,
                        status.HTTP_404_NOT_FOUND,
                    ),
                )
                collaboration.delete()

    def test_history_remains_readable_after_connection_cancellation(self):
        conversation = self.create_conversation()
        sent = self.send_message(conversation.data["id"], self.creator, "Before disconnect")
        self.assertEqual(sent.status_code, status.HTTP_201_CREATED)
        self.connection.status = Connection.Status.CANCELLED
        self.connection.save(update_fields=("status",))

        detail = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/",
        )
        history = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
        )

        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(history.status_code, status.HTTP_200_OK)
        self.assertEqual(history.data["results"][0]["id"], sent.data["id"])

    def test_nonparticipant_and_anonymous_cannot_post_messages(self):
        conversation = self.create_conversation()
        payload = {
            "body": "Unauthorized",
            "client_message_id": str(uuid.uuid4()),
        }

        self.authenticate(self.other_creator)
        nonparticipant = self.client.post(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            payload,
            format="json",
        )

        self.client.force_authenticate(user=None)
        anonymous = self.client.post(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            payload,
            format="json",
        )

        self.assertEqual(nonparticipant.status_code, status.HTTP_404_NOT_FOUND)
        self.assertIn(
            anonymous.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

    def test_admin_cannot_post_to_or_bypass_a_conversation(self):
        conversation = self.create_conversation()
        self.authenticate(self.admin)

        detail = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/",
        )
        history = self.client.get(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
        )
        post = self.client.post(
            f"/api/messaging/conversations/{conversation.data['id']}/messages/",
            {
                "body": "Unauthorized",
                "client_message_id": str(uuid.uuid4()),
            },
            format="json",
        )
        read = self.client.post(
            f"/api/messaging/conversations/{conversation.data['id']}/read/",
            {"message_id": 1},
            format="json",
        )

        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(history.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(post.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(read.status_code, status.HTTP_404_NOT_FOUND)

    def test_media_message_creation_failure_removes_saved_file_and_message(self):
        conversation = self.create_conversation()
        png = SimpleUploadedFile(
            "photo.png",
            b"\x89PNG\r\n\x1a\n" + (b"\x00" * 32) + b"IEND\xaeB`\x82",
            content_type="image/png",
        )
        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                with patch.object(Message, "save", side_effect=RuntimeError("database failure")):
                    self.authenticate(self.creator)
                    original_raise_request_exception = self.client.raise_request_exception
                    self.client.raise_request_exception = False
                    response = self.client.post(
                        f"/api/messaging/conversations/{conversation.data['id']}/attachments/",
                        {
                            "file": png,
                            "client_message_id": str(uuid.uuid4()),
                        },
                        format="multipart",
                    )
                    self.client.raise_request_exception = original_raise_request_exception
                    self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
                self.assertEqual(
                    Message.objects.filter(conversation_id=conversation.data["id"]).count(),
                    0,
                )
                self.assertFalse(
                    any(
                        file_path
                        for file_path in __import__("pathlib").Path(private_root).rglob("*")
                        if file_path.is_file()
                    )
                )

    def test_missing_attachment_file_returns_not_found(self):
        conversation = self.create_conversation()
        message = Message.objects.create(
            conversation_id=conversation.data["id"],
            sender=self.creator,
            message_type=Message.MessageType.ATTACHMENT,
            client_message_id=uuid.uuid4(),
        )
        attachment = MessageAttachment.objects.create(
            message=message,
            storage_key="messaging/messages/missing.bin",
            display_name="missing.bin",
            content_type="application/octet-stream",
            file_size=1,
        )

        with tempfile.TemporaryDirectory() as private_root:
            with override_settings(PRIVATE_MEDIA_ROOT=private_root):
                self.authenticate(self.creator)
                response = self.client.get(
                    f"/api/messaging/conversations/{conversation.data['id']}/attachments/{attachment.pk}/",
                )
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_after_id_cursor_rejects_cross_conversation_message(self):
        first = self.create_conversation()
        self.make_connection(self.creator, self.other_advertiser)
        second = self.create_conversation(
            {"recipient_id": self.other_advertiser.pk},
            user=self.creator,
        )
        foreign = self.send_message(first.data["id"], self.creator, "Foreign")

        response = self.client.get(
            f"/api/messaging/conversations/{second.data['id']}/messages/",
            {"after_id": foreign.data["id"]},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_private_profiles_do_not_expose_email_or_brand_name_to_unconnected_collaborator(self):
        self.connection.delete()
        collaboration = self.make_collaboration()
        conversation = self.create_conversation({"collaboration_id": collaboration.pk})

        self.assertEqual(
            conversation.data["other_participant"]["display_name"],
            "Advertiser",
        )
        self.assertNotIn("email", conversation.data["other_participant"])
        self.assertNotIn("organization_name", conversation.data["other_participant"])

    def test_public_advertiser_summary_uses_public_brand_name_only(self):
        self.advertiser.profile.visibility = UserProfile.Visibility.PUBLIC
        self.advertiser.profile.save(update_fields=("visibility",))
        AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Public Brand",
            business_email="private@example.test",
            visibility=AdvertiserProfile.Visibility.PUBLIC,
        )

        conversation = self.create_conversation()

        self.assertEqual(
            conversation.data["other_participant"]["display_name"],
            "Public Brand",
        )
        self.assertNotIn("business_email", conversation.data["other_participant"])


@skipUnless(
    connection.vendor == "postgresql",
    "PostgreSQL locking is required to exercise concurrent writes.",
)
class MessagingConcurrencyTests(TransactionTestCase):
    """Concurrency checks against a database with real transaction support."""

    def setUp(self):
        self.creator = User.objects.create_user(
            username="concurrent-creator",
            password="Synthetic-Test-Password-1!",
        )
        self.advertiser = User.objects.create_user(
            username="concurrent-advertiser",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.creator,
            role=UserProfile.Role.CREATOR,
        )
        UserProfile.objects.create(
            user=self.advertiser,
            role=UserProfile.Role.ADVERTISER,
        )
        self.connection = Connection.objects.create(
            requester=self.creator,
            recipient=self.advertiser,
            status=Connection.Status.ACCEPTED,
        )
        today = date.today()
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Concurrent campaign",
            description="Campaign description",
            objective="Awareness",
            category="Lifestyle",
            target_audience="Adults",
            platforms=["Instagram"],
            budget="500.00",
            start_date=today,
            end_date=today + timedelta(days=30),
            status=Campaign.Status.PUBLISHED,
        )

    def _run_concurrently(self, worker, count=6):
        barrier = threading.Barrier(count)

        def coordinated_worker(*args):
            close_old_connections()
            barrier.wait(timeout=5)
            try:
                return worker(*args)
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=count) as executor:
            futures = [executor.submit(coordinated_worker) for _ in range(count)]
            return [future.result(timeout=15) for future in futures]

    def test_concurrent_general_conversation_creation(self):
        results = self._run_concurrently(
            lambda: create_or_get_conversation(
                self.creator,
                {"recipient_id": self.advertiser.pk},
            )
        )

        conversation_ids = {conversation.pk for conversation, _ in results}
        self.assertEqual(len(conversation_ids), 1)
        self.assertEqual(
            Conversation.objects.filter(
                context_type=Conversation.ContextType.GENERAL,
                creator=self.creator,
                advertiser=self.advertiser,
            ).count(),
            1,
        )

    def test_concurrent_campaign_conversation_creation(self):
        results = self._run_concurrently(
            lambda: create_or_get_conversation(
                self.creator,
                {
                    "recipient_id": self.advertiser.pk,
                    "campaign_id": self.campaign.pk,
                },
            )
        )

        conversation_ids = {conversation.pk for conversation, _ in results}
        self.assertEqual(len(conversation_ids), 1)
        self.assertEqual(
            Conversation.objects.filter(
                context_type=Conversation.ContextType.CAMPAIGN,
                campaign=self.campaign,
                creator=self.creator,
                advertiser=self.advertiser,
            ).count(),
            1,
        )

    def test_concurrent_collaboration_conversation_creation(self):
        collaboration = CollaborationRequest.objects.create(
            creator=self.creator,
            advertiser=self.advertiser,
            campaign=self.campaign,
            proposed_deliverables="One short video",
            status=CollaborationRequest.Status.ACCEPTED,
        )

        results = self._run_concurrently(
            lambda: create_or_get_conversation(
                self.creator,
                {"collaboration_id": collaboration.pk},
            )
        )

        conversation_ids = {conversation.pk for conversation, _ in results}
        self.assertEqual(len(conversation_ids), 1)
        self.assertEqual(
            Conversation.objects.filter(
                context_type=Conversation.ContextType.COLLABORATION,
                collaboration=collaboration,
            ).count(),
            1,
        )

    def test_concurrent_same_sender_uuid_is_idempotent(self):
        conversation, _ = create_or_get_conversation(
            self.creator,
            {"recipient_id": self.advertiser.pk},
        )
        client_message_id = uuid.uuid4()

        results = self._run_concurrently(
            lambda: create_text_message(
                conversation,
                self.creator,
                client_message_id,
                "Concurrent idempotent message",
            )
        )

        self.assertEqual(sum(created for _, created in results), 1)
        self.assertEqual(
            Message.objects.filter(
                conversation=conversation,
                sender=self.creator,
                client_message_id=client_message_id,
            ).count(),
            1,
        )
        self.assertEqual(
            ConversationParticipant.objects.get(
                conversation=conversation,
                user=self.advertiser,
            ).unread_count,
            1,
        )

    def test_same_uuid_is_scoped_per_sender(self):
        conversation, _ = create_or_get_conversation(
            self.creator,
            {"recipient_id": self.advertiser.pk},
        )
        client_message_id = uuid.uuid4()

        creator_message, creator_created = create_text_message(
            conversation,
            self.creator,
            client_message_id,
            "From creator",
        )
        advertiser_message, advertiser_created = create_text_message(
            conversation,
            self.advertiser,
            client_message_id,
            "From advertiser",
        )

        self.assertTrue(creator_created)
        self.assertTrue(advertiser_created)
        self.assertNotEqual(creator_message.pk, advertiser_message.pk)
        self.assertEqual(
            Message.objects.filter(client_message_id=client_message_id).count(),
            2,
        )

    def test_concurrent_message_and_read_keep_unread_cursor_consistent(self):
        conversation, _ = create_or_get_conversation(
            self.creator,
            {"recipient_id": self.advertiser.pk},
        )
        first_message, _ = create_text_message(
            conversation,
            self.creator,
            uuid.uuid4(),
            "Read cursor baseline",
        )
        barrier = threading.Barrier(2)

        def send_after_cursor():
            return create_text_message(
                conversation,
                self.creator,
                uuid.uuid4(),
                "Message during read",
            )

        def read_baseline():
            return mark_conversation_read(
                conversation,
                self.advertiser,
                first_message.pk,
            )

        def coordinated(worker):
            close_old_connections()
            try:
                barrier.wait(timeout=5)
                return worker()
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            send_future = executor.submit(coordinated, send_after_cursor)
            read_future = executor.submit(coordinated, read_baseline)
            send_future.result(timeout=15)
            read_future.result(timeout=15)

        participant = ConversationParticipant.objects.get(
            conversation=conversation,
            user=self.advertiser,
        )
        self.assertEqual(participant.last_read_message_id, first_message.pk)
        self.assertEqual(participant.unread_count, 1)
        self.assertEqual(
            participant.unread_count,
            Message.objects.filter(
                conversation=conversation,
            )
            .exclude(sender=self.advertiser)
            .filter(
                Q(created_at__gt=participant.last_read_message.created_at)
                | Q(
                    created_at=participant.last_read_message.created_at,
                    pk__gt=participant.last_read_message.pk,
                )
            )
            .count(),
        )
