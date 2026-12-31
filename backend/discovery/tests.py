from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from collaborations.models import PortfolioItem
from connections.models import Connection


class DiscoveryPrivacyTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.public_creator = self._creator(
            "public-creator@example.com",
            "Public Creator",
            UserProfile.Visibility.PUBLIC,
        )
        self.private_creator = self._creator(
            "private-creator@example.com",
            "Private Creator",
            UserProfile.Visibility.PRIVATE,
        )
        self.public_org = self._organization(
            "public-org@example.com",
            "Public Org",
            AdvertiserProfile.Visibility.PUBLIC,
        )
        self.private_org = self._organization(
            "private-org@example.com",
            "Private Org",
            AdvertiserProfile.Visibility.PRIVATE,
        )

    def _creator(self, email, name, visibility):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="DiscoveryPass123!",
        )
        UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.CREATOR,
            creator_display_name=name,
            bio=f"{name} biography",
            categories=["Technology"],
            niche="Video production",
            skills=["Editing"],
            languages=["English"],
            location="Hyderabad",
            image_url="https://example.com/profile.jpg",
            visibility=visibility,
        )
        PortfolioItem.objects.create(
            creator=user,
            title="Public work",
            category="Technology",
            image_url="https://example.com/public.jpg",
            is_private=False,
        )
        PortfolioItem.objects.create(
            creator=user,
            title="Private work",
            category="Technology",
            image_url="https://example.com/private.jpg",
            is_private=True,
        )
        return user

    def _organization(self, email, name, visibility):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="DiscoveryPass123!",
        )
        UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.ADVERTISER,
            organization_name=name,
        )
        AdvertiserProfile.objects.create(
            user=user,
            business_name=name,
            business_email=f"internal-{email}",
            description=f"{name} description",
            industry="Technology",
            categories=["Software"],
            location="Hyderabad",
            website="https://example.com",
            visibility=visibility,
        )
        return user

    def test_anonymous_creator_discovery_excludes_private_and_private_media(self):
        response = self.client.get("/api/discovery/creators/")
        self.assertEqual(response.status_code, 200)
        ids = {item["id"] for item in response.data["results"]}
        self.assertIn(self.public_creator.pk, ids)
        self.assertNotIn(self.private_creator.pk, ids)

        creator = next(
            item
            for item in response.data["results"]
            if item["id"] == self.public_creator.pk
        )
        self.assertNotIn("email", creator)
        self.assertNotIn("phone", creator)
        self.assertEqual(len(creator["portfolio_preview"]), 1)
        self.assertEqual(
            creator["portfolio_preview"][0]["image_url"],
            "https://example.com/public.jpg",
        )

    def test_creator_search_and_filters(self):
        response = self.client.get(
            "/api/discovery/creators/",
            {
                "search": "Public",
                "category": "Technology",
                "niche": "Video",
                "skill": "Editing",
                "language": "English",
                "location": "Hyder",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(
            response.data["results"][0]["display_name"],
            "Public Creator",
        )

        empty = self.client.get(
            "/api/discovery/creators/",
            {"search": "does-not-exist"},
        )
        self.assertEqual(empty.data["count"], 0)

    def test_pending_connection_does_not_add_private_creator_to_discovery(self):
        advertiser = User.objects.create_user(
            username="discovery-advertiser@example.com",
            email="discovery-advertiser@example.com",
            password="DiscoveryPass123!",
        )
        UserProfile.objects.create(
            user=advertiser,
            role=UserProfile.Role.ADVERTISER,
        )
        AdvertiserProfile.objects.create(
            user=advertiser,
            business_name="Discovery Advertiser",
        )
        Connection.objects.create(
            requester=advertiser,
            recipient=self.private_creator,
            status=Connection.Status.PENDING,
        )
        self.client.force_authenticate(advertiser)

        response = self.client.get("/api/discovery/creators/")
        ids = {item["id"] for item in response.data["results"]}
        self.assertNotIn(self.private_creator.pk, ids)

    def test_accepted_connection_can_discover_private_creator_and_status_is_connected(self):
        advertiser = User.objects.create_user(
            username="connected-advertiser@example.com",
            email="connected-advertiser@example.com",
            password="DiscoveryPass123!",
        )
        UserProfile.objects.create(
            user=advertiser,
            role=UserProfile.Role.ADVERTISER,
        )
        AdvertiserProfile.objects.create(
            user=advertiser,
            business_name="Connected Advertiser",
        )
        connection = Connection.objects.create(
            requester=advertiser,
            recipient=self.private_creator,
            status=Connection.Status.ACCEPTED,
        )
        self.client.force_authenticate(advertiser)

        response = self.client.get("/api/discovery/creators/")
        private_card = next(
            item
            for item in response.data["results"]
            if item["id"] == self.private_creator.pk
        )
        self.assertTrue(private_card["connection_status"]["connected"])
        self.assertEqual(
            private_card["connection_status"]["id"],
            connection.pk,
        )

    def test_organization_discovery_privacy_search_and_filters(self):
        response = self.client.get("/api/discovery/organizations/")
        ids = {item["id"] for item in response.data["results"]}
        self.assertIn(self.public_org.pk, ids)
        self.assertNotIn(self.private_org.pk, ids)

        filtered = self.client.get(
            "/api/discovery/organizations/",
            {
                "search": "Public",
                "industry": "Tech",
                "category": "Software",
                "location": "Hyder",
            },
        )
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(len(filtered.data["results"]), 1)
        self.assertNotIn("business_email", filtered.data["results"][0])
        self.assertNotIn("contact_name", filtered.data["results"][0])
