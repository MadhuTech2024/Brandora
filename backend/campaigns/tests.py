from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import UserProfile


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

    def test_invalid_dates_are_rejected(self):
        payload = self._campaign_payload()
        payload["end_date"] = "2020-01-01"
        self.client.force_authenticate(self.advertiser)

        response = self.client.post("/api/campaigns/", payload, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("end_date", response.data)
