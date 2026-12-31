from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from advertisers.models import AdvertiserProfile

from .models import UserProfile


class LanguagePreferenceTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def create_account(self, role, email):
        user = User.objects.create_user(username=email, email=email, password="Password_12345!")
        UserProfile.objects.create(user=user, role=role)
        return user

    def test_account_language_change_updates_advertiser_profile(self):
        user = self.create_account(
            UserProfile.Role.ADVERTISER,
            "brand@example.test",
        )
        advertiser_profile = AdvertiserProfile.objects.create(
            user=user,
            business_name="Brand",
        )
        self.client.force_authenticate(user)

        response = self.client.patch(
            "/api/auth/profile/language/",
            {"preferred_language": "te"},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        user.profile.refresh_from_db()
        advertiser_profile.refresh_from_db()
        self.assertEqual(user.profile.preferred_language, "te")
        self.assertEqual(advertiser_profile.preferred_language, "te")
        self.assertEqual(response.data["preferred_language"], "te")

    def test_advertiser_profile_edits_keep_account_language_in_sync(self):
        user = self.create_account(
            UserProfile.Role.ADVERTISER,
            "org@example.test",
        )
        AdvertiserProfile.objects.create(user=user, business_name="Organization")
        self.client.force_authenticate(user)

        response = self.client.patch(
            "/api/advertiser/profile/",
            {"preferred_language": "ta"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        user.profile.refresh_from_db()
        self.assertEqual(user.profile.preferred_language, "ta")

    def test_invalid_language_is_rejected(self):
        user = self.create_account(
            UserProfile.Role.CREATOR,
            "creator@example.test",
        )
        self.client.force_authenticate(user)

        response = self.client.patch(
            "/api/auth/profile/language/",
            {"preferred_language": "fr"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        user.profile.refresh_from_db()
        self.assertEqual(user.profile.preferred_language, "en")
