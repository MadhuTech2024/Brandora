from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from .models import PortfolioItem
from connections.models import Connection


class PortfolioPrivacyTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = User.objects.create_user(
            username="portfolio-creator@example.com",
            email="portfolio-creator@example.com",
            password="PortfolioPass123!",
        )
        UserProfile.objects.create(
            user=self.creator,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Portfolio Creator",
            visibility=UserProfile.Visibility.PRIVATE,
        )
        self.advertiser = User.objects.create_user(
            username="portfolio-advertiser@example.com",
            email="portfolio-advertiser@example.com",
            password="PortfolioPass123!",
        )
        UserProfile.objects.create(
            user=self.advertiser,
            role=UserProfile.Role.ADVERTISER,
            organization_name="Portfolio Org",
        )
        AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Portfolio Org",
        )
        png = SimpleUploadedFile(
            "work.png",
            b"\x89PNG\r\n\x1a\n" + b"portfolio-test",
            content_type="image/png",
        )
        self.private_item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Private work",
            category="Technology",
            is_private=True,
            is_published=True,
            media_file=png,
        )

    def test_pending_connection_cannot_fetch_private_media(self):
        Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.PENDING,
        )
        self.client.force_authenticate(self.advertiser)
        response = self.client.get(
            f"/api/collaborations/portfolio/{self.private_item.pk}/media/"
        )
        self.assertIn(response.status_code, (403, 404))

    def test_owner_can_fetch_private_media(self):
        self.client.force_authenticate(self.creator)
        response = self.client.get(
            f"/api/collaborations/portfolio/{self.private_item.pk}/media/"
        )
        self.assertEqual(response.status_code, 200)

    def test_disconnected_connection_cannot_fetch_private_media(self):
        connection = Connection.objects.create(
            requester=self.advertiser,
            recipient=self.creator,
            status=Connection.Status.ACCEPTED,
        )
        self.client.force_authenticate(self.advertiser)
        allowed = self.client.get(
            f"/api/collaborations/portfolio/{self.private_item.pk}/media/"
        )
        self.assertEqual(allowed.status_code, 200)

        connection.status = Connection.Status.CANCELLED
        connection.save(update_fields=("status",))
        denied = self.client.get(
            f"/api/collaborations/portfolio/{self.private_item.pk}/media/"
        )
        self.assertIn(denied.status_code, (403, 404))

    def test_missing_media_returns_safe_not_found(self):
        item = PortfolioItem.objects.create(
            creator=self.creator,
            title="No file",
            category="Technology",
            is_private=True,
            is_published=True,
        )
        self.client.force_authenticate(self.creator)
        response = self.client.get(
            f"/api/collaborations/portfolio/{item.pk}/media/"
        )
        self.assertEqual(response.status_code, 404)

    def test_unpublished_item_is_hidden_from_non_owner(self):
        item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Draft work",
            category="Technology",
            is_published=False,
        )
        public_profile = self.creator.profile
        public_profile.visibility = UserProfile.Visibility.PUBLIC
        public_profile.save(update_fields=("visibility",))
        response = self.client.get(
            f"/api/collaborations/creator/{self.creator.pk}/portfolio/"
        )
        self.assertNotIn(
            item.pk,
            {entry["id"] for entry in response.data["items"]},
        )
