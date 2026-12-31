from datetime import date, timedelta
from tempfile import TemporaryDirectory
import uuid

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from accounts.models import UserProfile
from collaborations.models import CollaborationRequest, Deliverable

MINIMAL_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\x00\x00"
    b"\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
)


def make_test_image(name="sample.png"):
    return SimpleUploadedFile(name, MINIMAL_PNG, content_type="image/png")


class BrandoraMarketplaceE2ETests(APITestCase):
    def setUp(self):
        self.temp_media = TemporaryDirectory()
        self.media_override = override_settings(PRIVATE_MEDIA_ROOT=self.temp_media.name)
        self.media_override.enable()
        self.addCleanup(self.media_override.disable)
        self.addCleanup(self.temp_media.cleanup)

        self.advertiser_client = APIClient()
        self.creator_client = APIClient()
        self.other_creator_client = APIClient()

    def _register_and_login(self, client, email, password, role, extra=None):
        payload = {
            "email": email,
            "password": password,
            "confirm_password": password,
            "full_name": f"{email.split('@')[0].title()} User",
            "role": role,
            **(extra or {}),
        }
        reg = client.post("/api/auth/register/", payload, format="json")
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED, reg.data)

        login = client.post(
            "/api/auth/login/",
            {"email": email, "password": password},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.data)
        token = login.data["access"]
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return login.data["user"]

    def test_full_creator_and_organization_marketplace_workflow(self):
        org_user = self._register_and_login(
            self.advertiser_client,
            "org@brandora.test",
            "StrongPass!2026",
            UserProfile.Role.ADVERTISER,
            {"organization_name": "Northstar Studio", "industry": "Technology"},
        )
        creator_user = self._register_and_login(
            self.creator_client,
            "creator@brandora.test",
            "StrongPass!2026",
            UserProfile.Role.CREATOR,
            {"creator_display_name": "Maya Lin"},
        )
        self._register_and_login(
            self.other_creator_client,
            "other@brandora.test",
            "StrongPass!2026",
            UserProfile.Role.CREATOR,
            {"creator_display_name": "Other Creator"},
        )

        # 1. Organization updates profile & uploads logo
        profile_res = self.advertiser_client.patch(
            "/api/advertiser/profile/",
            {
                "business_name": "Northstar Studio",
                "industry": "Technology",
                "location": "Austin",
                "visibility": "PUBLIC",
                "description": "Tech hardware brand.",
            },
            format="json",
        )
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)

        logo_res = self.advertiser_client.patch(
            "/api/advertiser/profile/logo/",
            {"logo_file": make_test_image("logo.png")},
            format="multipart",
        )
        self.assertEqual(logo_res.status_code, status.HTTP_200_OK)

        # 2. Creator updates profile & uploads photo
        creator_profile_res = self.creator_client.patch(
            "/api/auth/creator/profile/",
            {
                "creator_display_name": "Maya Lin",
                "location": "Seattle",
                "bio": "Tech reviewer and video producer.",
                "niche": "Consumer Tech",
                "categories": ["Technology"],
                "platforms": ["YouTube"],
                "languages": ["English"],
                "audience_size": 85000,
                "starting_price": "950.00",
                "visibility": "PUBLIC",
            },
            format="json",
        )
        self.assertEqual(creator_profile_res.status_code, status.HTTP_200_OK)

        photo_res = self.creator_client.patch(
            "/api/auth/creator/profile/image/",
            {"profile_image": make_test_image("avatar.png")},
            format="multipart",
        )
        self.assertEqual(photo_res.status_code, status.HTTP_200_OK)

        # 3. Organization creates DRAFT campaign & uploads product image
        today = date.today()
        create_res = self.advertiser_client.post(
            "/api/campaigns/",
            {
                "title": "Smart Desk Lamp Launch",
                "description": "Showcase our adaptive studio desk lamp.",
                "objective": "Product awareness",
                "category": "Technology",
                "target_audience": "Remote engineers and designers",
                "platforms": ["YouTube", "Instagram"],
                "budget": "2000.00",
                "start_date": (today + timedelta(days=1)).isoformat(),
                "end_date": (today + timedelta(days=30)).isoformat(),
                "max_creators": 2,
                "deliverable_requirements": "1 dedicated 60s video",
                "guidelines": "Highlight CRI 98 lighting.",
                "status": "DRAFT",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED, create_res.data)
        campaign_id = create_res.data["id"]

        img_res = self.advertiser_client.post(
            f"/api/campaigns/{campaign_id}/product_images/",
            {"media_file": make_test_image("product.png")},
            format="multipart",
        )
        self.assertEqual(img_res.status_code, status.HTTP_201_CREATED)

        # Draft campaign must NOT appear in creator discovery yet
        discover_draft = self.creator_client.get("/api/campaigns/discover/")
        self.assertEqual(discover_draft.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in discover_draft.data["results"]],
            [],
        )

        # 4. Organization publishes campaign -> appears in creator discovery
        pub_res = self.advertiser_client.patch(
            f"/api/campaigns/{campaign_id}/",
            {"status": "PUBLISHED"},
            format="json",
        )
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertTrue(pub_res.data["is_published"])

        discover_pub = self.creator_client.get("/api/campaigns/discover/?category=Technology")
        self.assertEqual(discover_pub.status_code, status.HTTP_200_OK)
        ids = [item["id"] for item in discover_pub.data["results"]]
        self.assertIn(campaign_id, ids)

        # 5. Creator views detail and submits application
        detail_res = self.creator_client.get(f"/api/campaigns/discover/{campaign_id}/")
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data["advertiser_name"], "Northstar Studio")
        self.assertEqual(len(detail_res.data["product_images"]), 1)

        apply_res = self.creator_client.post(
            f"/api/campaigns/{campaign_id}/applications/",
            {
                "proposal_message": "I can produce a detailed desk setup video.",
                "proposed_compensation": "1200.00",
                "portfolio_item_ids": [],
            },
            format="json",
        )
        self.assertEqual(apply_res.status_code, status.HTTP_201_CREATED, apply_res.data)
        application_id = apply_res.data["id"]

        # Duplicate application is blocked
        dup_res = self.creator_client.post(
            f"/api/campaigns/{campaign_id}/applications/",
            {
                "proposal_message": "Duplicate pitch.",
                "proposed_compensation": "1100.00",
                "portfolio_item_ids": [],
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Organization accepts application -> collaboration created
        accept_res = self.advertiser_client.post(
            f"/api/campaigns/managed-applications/{application_id}/accept/",
            {},
            format="json",
        )
        self.assertEqual(accept_res.status_code, status.HTTP_200_OK, accept_res.data)
        self.assertEqual(accept_res.data["status"], "ACCEPTED")
        collaboration_id = accept_res.data["resulting_collaboration_id"]
        self.assertIsNotNone(collaboration_id)

        # 7. Messaging between organization and creator + authorization boundary
        conv_res = self.advertiser_client.post(
            "/api/messaging/conversations/",
            {"recipient_id": creator_user["id"], "campaign_id": campaign_id},
            format="json",
        )
        self.assertEqual(conv_res.status_code, status.HTTP_201_CREATED, conv_res.data)
        conversation_id = conv_res.data["id"]

        msg_res = self.advertiser_client.post(
            f"/api/messaging/conversations/{conversation_id}/messages/",
            {
                "body": "Excited to collaborate on the Smart Desk Lamp launch!",
                "client_message_id": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(msg_res.status_code, status.HTTP_201_CREATED, msg_res.data)

        # Unauthorized creator cannot read the conversation
        unauth_conv = self.other_creator_client.get(
            f"/api/messaging/conversations/{conversation_id}/"
        )
        self.assertIn(
            unauth_conv.status_code,
            (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND),
        )

        # 8. Deliverable submission -> Organization approval -> Analytics
        collaboration = CollaborationRequest.objects.get(pk=collaboration_id)
        deliverable = Deliverable.objects.create(
            collaboration=collaboration,
            title="60s YouTube Dedicated Segment",
            deliverable_type="VIDEO",
        )

        submit_deliv = self.creator_client.patch(
            f"/api/collaborations/creator/deliverables/{deliverable.id}/",
            {
                "content_url": "https://example.com/smart-desk-lamp-review",
                "notes": "Final 4K cut uploaded.",
            },
            format="json",
        )
        self.assertEqual(submit_deliv.status_code, status.HTTP_200_OK, submit_deliv.data)

        approve_deliv = self.advertiser_client.post(
            f"/api/collaborations/deliverables/{deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED, "review_notes": "Looks great!"},
            format="json",
        )
        self.assertEqual(approve_deliv.status_code, status.HTTP_200_OK, approve_deliv.data)

        # Verify creator & advertiser analytics endpoints respond cleanly
        creator_analytics = self.creator_client.get("/api/analytics/creator/overview/")
        self.assertEqual(creator_analytics.status_code, status.HTTP_200_OK)

        adv_analytics = self.advertiser_client.get("/api/analytics/organization/overview/")
        self.assertEqual(adv_analytics.status_code, status.HTTP_200_OK)
        self.assertEqual(org_user["role"], UserProfile.Role.ADVERTISER)
