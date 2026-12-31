from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from collaborations.models import CollaborationRequest, Deliverable
from connections.models import Connection
from .models import Campaign


class CampaignApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.advertiser = self._user("advertiser@example.com", UserProfile.Role.ADVERTISER)
        self.other_advertiser = self._user(
            "other@example.com",
            UserProfile.Role.ADVERTISER,
        )
        self.creator = self._user("creator@example.com", UserProfile.Role.CREATOR)

    def _user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="StrongPass123!",
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def _campaign_payload(self):
        today = timezone.localdate()
        return {
            "title": "Spring launch",
            "description": "Introduce a new product to a focused audience.",
            "objective": "Build awareness",
            "category": "Technology",
            "target_audience": "Design-conscious professionals",
            "platforms": ["Instagram", "YouTube"],
            "budget": "5000.00",
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=30)).isoformat(),
            "deliverable_requirements": "Two videos and four social assets.",
            "guidelines": "Keep the product claims factual.",
        }

    def test_advertiser_can_create_and_list_owned_campaign(self):
        self.client.force_authenticate(self.advertiser)
        create_response = self.client.post(
            "/api/campaigns/",
            self._campaign_payload(),
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)

        list_response = self.client.get("/api/campaigns/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(list_response.data["results"][0]["title"], "Spring launch")

    def test_advertiser_cannot_access_another_advertisers_campaign(self):
        self.client.force_authenticate(self.other_advertiser)
        create_response = self.client.post(
            "/api/campaigns/",
            self._campaign_payload(),
            format="json",
        )
        campaign_id = create_response.data["id"]

        self.client.force_authenticate(self.advertiser)
        response = self.client.get(f"/api/campaigns/{campaign_id}/")
        self.assertEqual(response.status_code, 404)

    def test_creator_cannot_create_campaign(self):
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            "/api/campaigns/",
            self._campaign_payload(),
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_campaign_status_can_follow_valid_transitions(self):
        self.client.force_authenticate(self.advertiser)
        create_response = self.client.post(
            "/api/campaigns/",
            self._campaign_payload(),
            format="json",
        )
        campaign_id = create_response.data["id"]

        response = self.client.patch(
            f"/api/campaigns/{campaign_id}/",
            {"status": Campaign.Status.PUBLISHED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], Campaign.Status.PUBLISHED)
        campaign = Campaign.objects.get(pk=campaign_id)
        self.assertTrue(campaign.is_published)

        self.client.force_authenticate(self.creator)
        discovery_response = self.client.get("/api/campaigns/discover/")
        self.assertEqual(discovery_response.status_code, 200)
        self.assertIn(
            campaign_id,
            [row["id"] for row in discovery_response.data["results"]],
        )

        detail_response = self.client.get(
            f"/api/campaigns/discover/{campaign_id}/"
        )
        self.assertEqual(detail_response.status_code, 200)

        png = SimpleUploadedFile(
            "product.png",
            b"\x89PNG\r\n\x1a\n" + b"product-image",
            content_type="image/png",
        )
        self.client.force_authenticate(self.advertiser)
        media_response = self.client.post(
            f"/api/campaigns/{campaign_id}/product_images/",
            {"media_file": png},
            format="multipart",
        )
        self.assertEqual(media_response.status_code, 201)
        campaign.refresh_from_db()
        self.assertEqual(campaign.product_images.count(), 1)

    def test_campaign_rejects_invalid_or_direct_cancellation_transitions(self):
        self.client.force_authenticate(self.advertiser)
        create_response = self.client.post(
            "/api/campaigns/",
            self._campaign_payload(),
            format="json",
        )
        campaign_id = create_response.data["id"]

        invalid_transition = self.client.patch(
            f"/api/campaigns/{campaign_id}/",
            {"status": Campaign.Status.IN_PROGRESS},
            format="json",
        )
        direct_cancellation = self.client.patch(
            f"/api/campaigns/{campaign_id}/",
            {"status": Campaign.Status.CANCELLED},
            format="json",
        )

        self.assertEqual(invalid_transition.status_code, 400)
        self.assertEqual(direct_cancellation.status_code, 400)

    def test_owner_can_cancel_without_deleting_campaign_or_history(self):
        today = timezone.localdate()
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="History campaign",
            description="A campaign with existing work.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=today,
            end_date=today + timedelta(days=30),
            status=Campaign.Status.IN_PROGRESS,
        )
        reviewed_at = timezone.now()
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=campaign,
            proposed_deliverables="One video.",
            status=CollaborationRequest.Status.REVISION_REQUESTED,
        )
        deliverable = Deliverable.objects.create(
            collaboration=collaboration,
            title="Product video",
            deliverable_type="Video",
            content_url="https://example.com/submission",
            status=Deliverable.Status.REVISION_REQUESTED,
            review_notes="Please revise the opening.",
            submitted_at=reviewed_at,
            reviewed_at=reviewed_at,
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(f"/api/campaigns/{campaign.id}/cancel/")

        self.assertEqual(response.status_code, 200)
        campaign.refresh_from_db()
        collaboration.refresh_from_db()
        deliverable.refresh_from_db()
        self.assertEqual(campaign.status, Campaign.Status.CANCELLED)
        self.assertTrue(Campaign.objects.filter(pk=campaign.pk).exists())
        self.assertEqual(
            collaboration.status,
            CollaborationRequest.Status.REVISION_REQUESTED,
        )
        self.assertEqual(
            deliverable.status,
            Deliverable.Status.REVISION_REQUESTED,
        )
        self.assertEqual(deliverable.review_notes, "Please revise the opening.")
        self.assertEqual(deliverable.reviewed_at, reviewed_at)

    def test_campaign_cancellation_is_idempotent(self):
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Idempotent cancellation",
            description="Cancellation can safely be repeated.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=timezone.localdate(),
            end_date=timezone.localdate() + timedelta(days=30),
        )
        self.client.force_authenticate(self.advertiser)

        first_response = self.client.delete(f"/api/campaigns/{campaign.id}/")
        repeated_response = self.client.delete(f"/api/campaigns/{campaign.id}/")

        self.assertEqual(first_response.status_code, 204)
        self.assertEqual(repeated_response.status_code, 204)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, Campaign.Status.CANCELLED)

    def test_other_advertiser_cannot_cancel_campaign(self):
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Owned campaign",
            description="Only its owner can cancel it.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=timezone.localdate(),
            end_date=timezone.localdate() + timedelta(days=30),
        )
        self.client.force_authenticate(self.other_advertiser)

        response = self.client.delete(f"/api/campaigns/{campaign.id}/")

        self.assertEqual(response.status_code, 404)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, Campaign.Status.DRAFT)

    def test_creator_cannot_cancel_campaign(self):
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Owned campaign",
            description="Creators cannot cancel campaigns.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=timezone.localdate(),
            end_date=timezone.localdate() + timedelta(days=30),
        )
        self.client.force_authenticate(self.creator)

        response = self.client.delete(f"/api/campaigns/{campaign.id}/")

        self.assertEqual(response.status_code, 403)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, Campaign.Status.DRAFT)

    def test_completed_campaign_cannot_be_cancelled_or_deleted(self):
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Completed campaign",
            description="Completed campaigns are terminal.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=timezone.localdate(),
            end_date=timezone.localdate() + timedelta(days=30),
            status=Campaign.Status.COMPLETED,
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.delete(f"/api/campaigns/{campaign.id}/")

        self.assertEqual(response.status_code, 409)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, Campaign.Status.COMPLETED)

    def test_invalid_dates_are_rejected(self):
        payload = self._campaign_payload()
        payload["end_date"] = "2020-01-01"
        self.client.force_authenticate(self.advertiser)

        response = self.client.post("/api/campaigns/", payload, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("end_date", response.data)


class CampaignDiscoveryApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.advertiser = self._user("publisher@example.com", UserProfile.Role.ADVERTISER)
        UserProfile.objects.filter(user=self.advertiser).update(
            organization_name="Glow Naturals",
        )
        self.creator = self._user("discoverer@example.com", UserProfile.Role.CREATOR)
        self.private_profile = AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Glow Naturals",
            business_email="private@example.com",
            location="Private Location",
            logo_url="https://example.com/private-logo.png",
            visibility=AdvertiserProfile.Visibility.PRIVATE,
        )

    def _user(self, email, role):
        user = User.objects.create_user(username=email, email=email, password="StrongPass123!")
        UserProfile.objects.create(user=user, role=role)
        return user

    def _campaign(self, title, *, status=Campaign.Status.PUBLISHED, category="Beauty", budget=2500):
        today = timezone.localdate()
        return Campaign.objects.create(
            advertiser=self.advertiser,
            title=title,
            description=f"Promote {title}.",
            objective="Build awareness",
            category=category,
            target_audience="Skincare enthusiasts",
            platforms=["Instagram", "TikTok"],
            budget=budget,
            start_date=today,
            end_date=today + timedelta(days=30),
            deliverable_requirements="One short video",
            status=status,
        )

    def test_published_campaign_is_discoverable_even_when_advertiser_profile_is_private(self):
        campaign = self._campaign("Organic skincare")
        self.client.force_authenticate(self.creator)

        response = self.client.get("/api/campaigns/discover/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.data["results"]], [campaign.id])
        self.assertEqual(response.data["results"][0]["advertiser_name"], "Advertiser")
        self.assertEqual(response.data["results"][0]["advertiser_logo"], "")
        self.assertEqual(response.data["results"][0]["advertiser_location"], "")
        self.assertNotIn("business_email", response.data["results"][0])

    def test_draft_cancelled_and_completed_campaigns_are_hidden(self):
        self._campaign("Draft", status=Campaign.Status.DRAFT)
        self._campaign("Cancelled", status=Campaign.Status.CANCELLED)
        self._campaign("Completed", status=Campaign.Status.COMPLETED)

        response = self.client.get("/api/campaigns/discover/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["results"], [])

    def test_published_campaign_detail_is_available_but_draft_detail_is_hidden(self):
        published = self._campaign("Public detail")
        draft = self._campaign("Private draft", status=Campaign.Status.DRAFT)

        published_response = self.client.get(f"/api/campaigns/discover/{published.id}/")
        draft_response = self.client.get(f"/api/campaigns/discover/{draft.id}/")

        self.assertEqual(published_response.status_code, 200)
        self.assertEqual(published_response.data["title"], "Public detail")
        self.assertEqual(draft_response.status_code, 404)

    def test_moderation_restricted_campaign_is_hidden_but_owner_can_retrieve_it(self):
        campaign = self._campaign("Restricted campaign")
        campaign.is_moderation_restricted = True
        campaign.save(update_fields=("is_moderation_restricted",))

        public_list = self.client.get("/api/campaigns/discover/")
        public_detail = self.client.get(
            f"/api/campaigns/discover/{campaign.id}/"
        )
        self.assertEqual(public_list.status_code, 200)
        self.assertNotIn(campaign.id, [row["id"] for row in public_list.data["results"]])
        self.assertEqual(public_detail.status_code, 404)

        self.client.force_authenticate(self.advertiser)
        owner_detail = self.client.get(f"/api/campaigns/{campaign.id}/")
        self.assertEqual(owner_detail.status_code, 200)
        self.assertTrue(owner_detail.data["is_moderation_restricted"])

    def test_search_category_budget_and_private_location_filters(self):
        matching = self._campaign("Organic skincare", budget=2500)
        self._campaign("Winter jackets", category="Fashion", budget=9000)

        response = self.client.get(
            "/api/campaigns/discover/",
            {
                "search": "organic",
                "category": "beauty",
                "min_budget": "2000",
                "max_budget": "3000",
            },
        )
        private_location_response = self.client.get(
            "/api/campaigns/discover/",
            {"location": "Private"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.data["results"]], [matching.id])
        self.assertEqual(private_location_response.data["results"], [])

    def test_location_filter_uses_only_public_advertiser_profiles(self):
        self.private_profile.visibility = AdvertiserProfile.Visibility.PUBLIC
        self.private_profile.save(update_fields=["visibility"])
        campaign = self._campaign("Local skincare")

        response = self.client.get(
            "/api/campaigns/discover/",
            {"location": "Private"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.data["results"]], [campaign.id])
        self.assertEqual(
            response.data["results"][0]["advertiser_location"],
            "Private Location",
        )
        self.assertEqual(
            response.data["results"][0]["advertiser_name"],
            "Glow Naturals",
        )

    def test_pagination_is_supported(self):
        campaigns = [self._campaign(f"Campaign {index}") for index in range(3)]

        response = self.client.get("/api/campaigns/discover/?page_size=2&page=2")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 3)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertIsNotNone(response.data["previous"])
        self.assertIsNone(response.data["next"])
        self.assertEqual(response.data["results"][0]["id"], campaigns[0].id)

    def test_invalid_budget_filter_returns_validation_error(self):
        for value in ("not-a-number", "NaN", "Infinity", "-1"):
            with self.subTest(value=value):
                response = self.client.get(
                    "/api/campaigns/discover/",
                    {"min_budget": value},
                )

                self.assertEqual(response.status_code, 400)
                self.assertIn("min_budget", response.data)

    def test_connection_status_uses_latest_record_for_the_creator_and_advertiser(self):
        campaign = self._campaign("Connection history")
        accepted = Connection.objects.create(
            requester=self.creator,
            recipient=self.advertiser,
            status=Connection.Status.ACCEPTED,
        )
        rejected = Connection.objects.create(
            requester=self.creator,
            recipient=self.advertiser,
            status=Connection.Status.REJECTED,
        )
        Connection.objects.filter(pk=accepted.pk).update(
            created_at=timezone.now() - timedelta(days=1),
        )
        self.client.force_authenticate(self.creator)

        response = self.client.get(
            f"/api/campaigns/discover/{campaign.id}/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["connection_status"],
            {
                "id": rejected.id,
                "status": Connection.Status.REJECTED,
                "connected": False,
                "direction": "OUTGOING",
            },
        )

    def test_connection_api_lifecycle_is_reflected_by_campaign_detail(self):
        campaign = self._campaign("Connection workflow")
        self.client.force_authenticate(self.creator)

        created = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.advertiser.pk},
            format="json",
        )
        pending_detail = self.client.get(
            f"/api/campaigns/discover/{campaign.pk}/",
        )

        self.assertEqual(created.status_code, 201)
        self.assertEqual(
            pending_detail.data["connection_status"],
            {
                "id": created.data["id"],
                "status": Connection.Status.PENDING,
                "connected": False,
                "direction": "OUTGOING",
            },
        )

        self.client.force_authenticate(self.advertiser)
        accepted = self.client.post(
            f"/api/connections/requests/{created.data['id']}/accept/",
        )
        self.client.force_authenticate(self.creator)
        accepted_detail = self.client.get(
            f"/api/campaigns/discover/{campaign.pk}/",
        )

        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(
            accepted_detail.data["connection_status"],
            {
                "id": created.data["id"],
                "status": Connection.Status.ACCEPTED,
                "connected": True,
                "direction": "OUTGOING",
            },
        )
