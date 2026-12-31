from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from collaborations.models import PortfolioItem

from .models import Connection


class ProfilePrivacyAndConnectionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = User.objects.create_user(
            username="creator@privacy.test",
            email="creator@privacy.test",
            password="PrivacyPass123!",
        )
        self.creator_profile = UserProfile.objects.create(
            user=self.creator,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Privacy Creator",
            bio="Private biography",
            visibility=UserProfile.Visibility.PRIVATE,
        )
        self.advertiser = User.objects.create_user(
            username="advertiser@privacy.test",
            email="advertiser@privacy.test",
            password="PrivacyPass123!",
        )
        self.advertiser_profile = UserProfile.objects.create(
            user=self.advertiser,
            role=UserProfile.Role.ADVERTISER,
            organization_name="Privacy Org",
        )
        self.organization_profile = AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Privacy Org",
            description="Private organization description",
            visibility=AdvertiserProfile.Visibility.PRIVATE,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user)

    def test_private_creator_profile_is_hidden_until_connected(self):
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_private"])
        self.assertEqual(response.data["display_name"], "Private creator")
        self.assertNotIn("biography", response.data)
        self.assertNotIn("portfolio", response.data)

        request = Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.PENDING,
        )
        self.authenticate(self.advertiser)
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        self.assertTrue(response.data["is_private"])
        self.assertEqual(response.data["display_name"], "Private creator")
        self.assertNotIn("biography", response.data)

        request.status = Connection.Status.ACCEPTED
        request.save(update_fields=("status",))
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        self.assertFalse(response.data["is_private"])
        self.assertEqual(response.data["biography"], "Private biography")

    def test_public_creator_profile_visible_anonymously(self):
        self.creator_profile.visibility = UserProfile.Visibility.PUBLIC
        self.creator_profile.save(update_fields=("visibility",))
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["is_private"])
        self.assertEqual(response.data["display_name"], "Privacy Creator")

    def test_public_organization_profile_visible_anonymously(self):
        self.organization_profile.visibility = AdvertiserProfile.Visibility.PUBLIC
        self.organization_profile.save(update_fields=("visibility",))
        response = self.client.get(
            f"/api/connections/profiles/organization/{self.advertiser.pk}/"
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["is_private"])
        self.assertEqual(response.data["description"], "Private organization description")

    def test_private_organization_profile_does_not_expose_business_name(self):
        response = self.client.get(
            f"/api/connections/profiles/organization/{self.advertiser.pk}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_private"])
        self.assertEqual(response.data["name"], "Private organization")
        self.assertNotIn("description", response.data)
        self.assertNotIn("website", response.data)

    def test_visibility_update_is_owner_only(self):
        self.authenticate(self.creator)
        response = self.client.patch(
            "/api/auth/profile/visibility/",
            {"visibility": "PUBLIC"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.creator_profile.refresh_from_db()
        self.assertEqual(self.creator_profile.visibility, "PUBLIC")

        other_creator = User.objects.create_user(
            username="other@privacy.test",
            email="other@privacy.test",
            password="PrivacyPass123!",
        )
        UserProfile.objects.create(
            user=other_creator,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Other",
        )
        self.authenticate(other_creator)
        response = self.client.patch(
            "/api/auth/profile/visibility/",
            {"visibility": "PRIVATE"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.creator_profile.refresh_from_db()
        self.assertEqual(self.creator_profile.visibility, "PUBLIC")

    def test_creator_can_request_connection_and_recipient_accepts(self):
        self.authenticate(self.creator)
        response = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.advertiser.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        connection_id = response.data["id"]

        self.authenticate(self.advertiser)
        response = self.client.post(
            f"/api/connections/requests/{connection_id}/accept/"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "ACCEPTED")

    def test_advertiser_can_request_connection(self):
        self.authenticate(self.advertiser)
        response = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.creator.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], "PENDING")

    def test_duplicate_pending_self_and_invalid_role_rejected(self):
        self.authenticate(self.advertiser)
        first = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.creator.pk},
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        duplicate = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.creator.pk},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 400)

        self_connection = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.advertiser.pk},
            format="json",
        )
        self.assertEqual(self_connection.status_code, 400)

    def test_recipient_reject_and_requester_cancel(self):
        self.authenticate(self.advertiser)
        created = self.client.post(
            "/api/connections/requests/",
            {"user_id": self.creator.pk},
            format="json",
        )
        connection_id = created.data["id"]

        unauthorized = self.client.post(
            f"/api/connections/requests/{connection_id}/reject/"
        )
        self.assertEqual(unauthorized.status_code, 403)

        self.authenticate(self.creator)
        rejected = self.client.post(
            f"/api/connections/requests/{connection_id}/reject/"
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual(rejected.data["status"], "REJECTED")

        second = Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.PENDING,
        )
        self.authenticate(self.advertiser)
        cancelled = self.client.post(
            f"/api/connections/requests/{second.pk}/cancel/"
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.data["status"], "CANCELLED")

    def test_either_party_can_disconnect_and_access_is_removed(self):
        connection = Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.ACCEPTED,
        )
        self.authenticate(self.creator)
        response = self.client.delete(f"/api/connections/{connection.pk}/")
        self.assertEqual(response.status_code, 204)

        self.authenticate(self.advertiser)
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        self.assertNotIn("biography", response.data)

    def test_private_portfolio_hidden_then_visible_to_connection(self):
        private_item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Private portfolio",
            description="Protected media",
            category="Technology",
            image_url="https://example.test/private-image.jpg",
            is_private=True,
        )
        public_item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Public portfolio",
            description="Public media",
            category="Technology",
            is_private=False,
        )

        self.creator_profile.visibility = UserProfile.Visibility.PUBLIC
        self.creator_profile.save(update_fields=("visibility",))
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        portfolio_ids = {item["id"] for item in response.data["portfolio"]}
        self.assertIn(public_item.pk, portfolio_ids)
        self.assertNotIn(private_item.pk, portfolio_ids)

        connection = Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.ACCEPTED,
        )
        self.authenticate(self.advertiser)
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        portfolio_ids = {item["id"] for item in response.data["portfolio"]}
        self.assertIn(public_item.pk, portfolio_ids)
        self.assertIn(private_item.pk, portfolio_ids)

        connection.status = Connection.Status.CANCELLED
        connection.save(update_fields=("status",))
        response = self.client.get(
            f"/api/connections/profiles/creator/{self.creator.pk}/"
        )
        portfolio_ids = {item["id"] for item in response.data["portfolio"]}
        self.assertNotIn(private_item.pk, portfolio_ids)
