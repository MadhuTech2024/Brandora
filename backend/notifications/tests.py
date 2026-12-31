from datetime import timedelta
from pathlib import Path
import tempfile
import uuid
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from django.core.files.uploadedfile import SimpleUploadedFile

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest
from messaging.models import (
    Conversation,
    ConversationParticipant,
    Message,
    MessageAttachment,
)
from messaging.services import create_media_message, create_text_message

from .models import ApplicationNotification


class NotificationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = self.make_user("creator@example.test", UserProfile.Role.CREATOR)
        self.advertiser = self.make_user(
            "advertiser@example.test",
            UserProfile.Role.ADVERTISER,
        )
        self.other_creator = self.make_user(
            "other-creator@example.test",
            UserProfile.Role.CREATOR,
        )
        self.admin = self.make_user("admin@example.test", UserProfile.Role.ADMIN)

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def create_notification(self, recipient, *, title="Campaign update", read_at=None):
        return ApplicationNotification.objects.create(
            recipient=recipient,
            event_type=ApplicationNotification.EventType.SUBMITTED,
            event_key=f"test:{recipient.pk}:{uuid.uuid4()}",
            title=title,
            description="A notification for testing.",
            related_entity_type=ApplicationNotification.RelatedEntityType.APPLICATION,
            related_entity_id=1,
            read_at=read_at,
        )

    def test_all_notification_endpoints_require_authentication(self):
        self.client.force_authenticate(user=None)
        requests = (
            self.client.get("/api/notifications/"),
            self.client.get("/api/notifications/unread-count/"),
            self.client.post("/api/notifications/read-all/"),
            self.client.post("/api/notifications/1/read/"),
        )
        self.assertEqual([response.status_code for response in requests], [401] * 4)

    def test_creator_and_advertiser_only_see_their_own_records(self):
        creator_notification = self.create_notification(self.creator)
        advertiser_notification = self.create_notification(self.advertiser)
        self.create_notification(self.other_creator)

        for user, expected_id in (
            (self.creator, creator_notification.pk),
            (self.advertiser, advertiser_notification.pk),
        ):
            with self.subTest(role=user.profile.role):
                self.client.force_authenticate(user)
                response = self.client.get("/api/notifications/")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    [item["id"] for item in response.data["results"]],
                    [expected_id],
                )
                self.assertNotIn("recipient", response.data["results"][0])
                self.assertNotIn("actor", response.data["results"][0])
                self.assertNotIn("event_key", response.data["results"][0])

    def test_empty_notification_list_returns_an_empty_page(self):
        self.client.force_authenticate(self.creator)

        response = self.client.get("/api/notifications/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 0)
        self.assertEqual(response.data["results"], [])

    def test_admin_can_only_see_and_mark_their_own_notifications(self):
        own_notification = self.create_notification(self.admin, title="Admin event")
        other_notification = self.create_notification(self.creator)
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data["results"]], [own_notification.pk])
        self.assertEqual(
            self.client.post(
                f"/api/notifications/{other_notification.pk}/read/",
                {"recipient": self.admin.pk, "read_at": None},
                format="json",
            ).status_code,
            404,
        )
        self.assertIsNone(other_notification.read_at)

    def test_list_filters_unread_and_paginates_newest_first(self):
        older = self.create_notification(self.creator, title="Older")
        newest = self.create_notification(self.creator, title="Newest")
        read = self.create_notification(
            self.creator,
            title="Already read",
            read_at=timezone.now(),
        )
        ApplicationNotification.objects.filter(pk=older.pk).update(
            created_at=timezone.now() - timedelta(days=1),
        )
        ApplicationNotification.objects.filter(pk=newest.pk).update(
            created_at=timezone.now(),
        )
        self.client.force_authenticate(self.creator)

        response = self.client.get("/api/notifications/?status=all&limit=1")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 3)
        self.assertEqual([item["id"] for item in response.data["results"]], [newest.pk])
        self.assertIsNotNone(response.data["next"])

        unread = self.client.get("/api/notifications/?status=unread&limit=10")
        self.assertEqual(
            {item["id"] for item in unread.data["results"]},
            {older.pk, newest.pk},
        )
        second_page = self.client.get(
            "/api/notifications/?status=all&limit=1&page=2"
        )
        second_page_ids = {item["id"] for item in second_page.data["results"]}
        self.assertEqual(second_page.status_code, 200)
        self.assertEqual(len(second_page_ids), 1)
        self.assertNotIn(newest.pk, second_page_ids)
        all_items = self.client.get("/api/notifications/?status=all")
        self.assertIn(read.pk, {item["id"] for item in all_items.data["results"]})

    def test_invalid_filter_and_pagination_are_rejected(self):
        self.client.force_authenticate(self.creator)
        for query in (
            "status=pending",
            "limit=abc",
            "limit=0",
            "limit=101",
            "page=abc",
            "page=0",
        ):
            with self.subTest(query=query):
                response = self.client.get(f"/api/notifications/?{query}")
                self.assertEqual(response.status_code, 400)

    def test_mark_one_read_is_idempotent_and_cross_user_access_is_hidden(self):
        notification = self.create_notification(self.creator)
        another = self.create_notification(self.advertiser)
        self.client.force_authenticate(self.creator)

        first = self.client.post(f"/api/notifications/{notification.pk}/read/")
        first_read_at = first.data["read_at"]
        second = self.client.post(f"/api/notifications/{notification.pk}/read/")
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.data["read_at"], first_read_at)
        self.assertEqual(
            self.client.post(f"/api/notifications/{another.pk}/read/").status_code,
            404,
        )
        self.assertEqual(
            self.client.post("/api/notifications/99999999/read/").status_code,
            404,
        )

    def test_mark_all_read_and_unread_count_are_recipient_scoped(self):
        first = self.create_notification(self.creator)
        second = self.create_notification(self.creator)
        advertiser_notification = self.create_notification(self.advertiser)
        self.client.force_authenticate(self.creator)

        self.assertEqual(
            self.client.get("/api/notifications/unread-count/").data["unread_count"],
            2,
        )
        marked = self.client.post("/api/notifications/read-all/")
        self.assertEqual(marked.data["updated"], 2)
        self.assertEqual(
            self.client.get("/api/notifications/unread-count/").data["unread_count"],
            0,
        )
        repeated = self.client.post("/api/notifications/read-all/")
        self.assertEqual(repeated.data["updated"], 0)
        self.assertIsNotNone(
            ApplicationNotification.objects.get(pk=first.pk).read_at
        )
        self.assertIsNotNone(
            ApplicationNotification.objects.get(pk=second.pk).read_at
        )
        self.client.force_authenticate(self.advertiser)
        self.assertEqual(
            self.client.get("/api/notifications/unread-count/").data["unread_count"],
            1,
        )
        self.assertIsNone(
            ApplicationNotification.objects.get(pk=advertiser_notification.pk).read_at
        )

    def test_notification_creation_is_not_publicly_writable(self):
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            "/api/notifications/",
            {
                "recipient": self.advertiser.pk,
                "event_type": ApplicationNotification.EventType.SUBMITTED,
                "title": "Spoofed notification",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 405)
        self.assertFalse(
            ApplicationNotification.objects.filter(title="Spoofed notification").exists()
        )


class NotificationIntegrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.advertiser = self.make_user(
            "brand@example.test",
            UserProfile.Role.ADVERTISER,
        )
        self.creator = self.make_user("creator@example.test", UserProfile.Role.CREATOR)
        self.other_creator = self.make_user(
            "other-creator@example.test",
            UserProfile.Role.CREATOR,
        )
        today = timezone.localdate()
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Spring campaign",
            description="A campaign description.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["Instagram"],
            budget="1000.00",
            start_date=today,
            end_date=today + timedelta(days=30),
            status=Campaign.Status.PUBLISHED,
        )

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def invite_creator(self, creator):
        self.client.force_authenticate(self.advertiser)
        return self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": creator.pk,
                "campaign_id": self.campaign.pk,
                "proposed_deliverables": "One short video",
                "message": "Please review this invitation.",
                "budget": "250.00",
            },
            format="json",
        )

    def test_collaboration_request_and_response_notify_the_other_party_once(self):
        invited = self.invite_creator(self.creator)
        self.assertEqual(invited.status_code, 201)
        collaboration_id = invited.data["id"]
        request_notification = ApplicationNotification.objects.get(
            event_type=ApplicationNotification.EventType.COLLABORATION_REQUESTED,
        )
        self.assertEqual(request_notification.recipient_id, self.creator.pk)
        self.assertEqual(request_notification.actor_id, self.advertiser.pk)
        self.assertEqual(request_notification.related_entity_id, collaboration_id)

        self.client.force_authenticate(self.creator)
        accepted = self.client.post(
            f"/api/collaborations/creator/requests/{collaboration_id}/respond/",
            {"decision": CollaborationRequest.Status.ACCEPTED},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200)
        accepted_notification = ApplicationNotification.objects.get(
            event_type=ApplicationNotification.EventType.COLLABORATION_ACCEPTED,
        )
        self.assertEqual(accepted_notification.recipient_id, self.advertiser.pk)
        self.assertEqual(accepted_notification.actor_id, self.creator.pk)
        self.assertEqual(
            self.client.post(
                f"/api/collaborations/creator/requests/{collaboration_id}/respond/",
                {"decision": CollaborationRequest.Status.ACCEPTED},
                format="json",
            ).status_code,
            409,
        )
        self.assertEqual(
            ApplicationNotification.objects.filter(
                related_entity_id=collaboration_id,
            ).count(),
            2,
        )

    def test_rejected_collaboration_response_notifies_advertiser(self):
        invited = self.invite_creator(self.other_creator)
        self.assertEqual(invited.status_code, 201)
        self.client.force_authenticate(self.other_creator)
        rejected = self.client.post(
            f"/api/collaborations/creator/requests/{invited.data['id']}/respond/",
            {"decision": CollaborationRequest.Status.REJECTED},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200)
        notification = ApplicationNotification.objects.get(
            event_type=ApplicationNotification.EventType.COLLABORATION_REJECTED,
        )
        self.assertEqual(notification.recipient_id, self.advertiser.pk)
        self.assertEqual(notification.actor_id, self.other_creator.pk)

    def test_collaboration_failure_rolls_back_its_notification(self):
        self.client.force_authenticate(self.advertiser)
        with patch(
            "collaborations.views.create_notification",
            side_effect=RuntimeError("simulated notification failure"),
        ):
            with self.assertRaises(RuntimeError):
                self.client.post(
                    "/api/collaborations/requests/",
                    {
                        "creator_id": self.creator.pk,
                        "campaign_id": self.campaign.pk,
                        "proposed_deliverables": "One short video",
                    },
                    format="json",
                )
        self.assertFalse(CollaborationRequest.objects.exists())
        self.assertFalse(ApplicationNotification.objects.exists())

    def make_messaging_conversation(self):
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="One video",
            status=CollaborationRequest.Status.ACCEPTED,
        )
        conversation = Conversation.objects.create(
            creator=self.creator,
            advertiser=self.advertiser,
            campaign=self.campaign,
            collaboration=collaboration,
            context_type=Conversation.ContextType.COLLABORATION,
        )
        creator_participant = ConversationParticipant.objects.create(
            conversation=conversation,
            user=self.creator,
        )
        advertiser_participant = ConversationParticipant.objects.create(
            conversation=conversation,
            user=self.advertiser,
        )
        return conversation, creator_participant, advertiser_participant

    def test_text_message_notifies_recipient_once_without_exposing_body(self):
        conversation, _, advertiser_participant = self.make_messaging_conversation()
        client_message_id = uuid.uuid4()

        message, created = create_text_message(
            conversation,
            self.creator,
            client_message_id,
            "Confidential discussion text.",
        )
        duplicate, duplicate_created = create_text_message(
            conversation,
            self.creator,
            client_message_id,
            "Confidential discussion text.",
        )

        self.assertTrue(created)
        self.assertFalse(duplicate_created)
        self.assertEqual(message.pk, duplicate.pk)
        notification = ApplicationNotification.objects.get(
            event_type=ApplicationNotification.EventType.MESSAGE_RECEIVED,
        )
        self.assertEqual(notification.recipient_id, self.advertiser.pk)
        self.assertEqual(notification.actor_id, self.creator.pk)
        self.assertEqual(notification.related_entity_id, conversation.pk)
        self.assertNotIn("Confidential discussion text", notification.description)
        advertiser_participant.refresh_from_db()
        self.assertEqual(advertiser_participant.unread_count, 1)

    def test_media_notification_failure_rolls_back_and_removes_uploaded_file(self):
        conversation, _, _ = self.make_messaging_conversation()
        image_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 4 + b"IEND\xaeB`\x82"

        with tempfile.TemporaryDirectory() as media_root:
            with override_settings(PRIVATE_MEDIA_ROOT=media_root):
                upload = SimpleUploadedFile(
                    "campaign.png",
                    image_bytes,
                    content_type="image/png",
                )
                with patch(
                    "messaging.services.create_notification",
                    side_effect=RuntimeError("simulated notification failure"),
                ):
                    with self.assertRaises(RuntimeError):
                        create_media_message(
                            conversation,
                            self.creator,
                            uuid.uuid4(),
                            upload,
                            Message.MessageType.ATTACHMENT,
                        )

                self.assertFalse(Message.objects.exists())
                self.assertFalse(MessageAttachment.objects.exists())
                self.assertFalse(ApplicationNotification.objects.exists())
                self.assertEqual(
                    [path for path in Path(media_root).rglob("*") if path.is_file()],
                    [],
                )
