from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .models import UserProfile


class AuthenticationTests(TestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        csrf_response = self.client.get("/api/auth/csrf/")
        self.assertEqual(csrf_response.status_code, 200)
        self.csrf_token = self.client.cookies["csrftoken"].value
        self.headers = {"HTTP_X_CSRFTOKEN": self.csrf_token}

    def test_advertiser_registration_returns_user_and_access_token(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "full_name": "Alex Morgan",
                "email": "alex@example.com",
                "password": "StrongPass123!",
                "role": "ADVERTISER",
                "organization_name": "Northstar Labs",
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(response.status_code, 201)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["role"], "ADVERTISER")

    def test_advertiser_and_creator_registration_create_profiles_and_me_returns_role(self):
        advertiser_response = self.client.post(
            "/api/auth/register/",
            {
                "full_name": "Jordan Lee",
                "email": "jordan.adv@example.com",
                "password": "StrongPass123!",
                "role": "ADVERTISER",
                "organization_name": "BrandCo",
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(advertiser_response.status_code, 201)
        self.assertEqual(advertiser_response.data["user"]["role"], "ADVERTISER")
        adv_user = User.objects.get(email="jordan.adv@example.com")
        self.assertEqual(adv_user.profile.role, UserProfile.Role.ADVERTISER)
        adv_me = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {advertiser_response.data['access']}",
        )
        self.assertEqual(adv_me.status_code, 200)
        self.assertEqual(adv_me.data["role"], "ADVERTISER")

        creator_response = self.client.post(
            "/api/auth/register/",
            {
                "full_name": "Casey Rivera",
                "email": "casey.creator@example.com",
                "password": "StrongPass123!",
                "role": "CREATOR",
                "creator_display_name": "Casey Creates",
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(creator_response.status_code, 201)
        self.assertEqual(creator_response.data["user"]["role"], "CREATOR")
        creator_user = User.objects.get(email="casey.creator@example.com")
        self.assertEqual(creator_user.profile.role, UserProfile.Role.CREATOR)
        creator_me = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {creator_response.data['access']}",
        )
        self.assertEqual(creator_me.status_code, 200)
        self.assertEqual(creator_me.data["role"], "CREATOR")

    def test_creator_registration_requires_display_name(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "full_name": "Taylor Reed",
                "email": "taylor@example.com",
                "password": "StrongPass123!",
                "role": "CREATOR",
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("creator_display_name", response.data)

    def test_duplicate_email_is_rejected(self):
        user = User.objects.create_user(
            username="duplicate@example.com",
            email="duplicate@example.com",
            password="StrongPass123!",
        )
        UserProfile.objects.create(user=user, role=UserProfile.Role.CREATOR)
        response = self.client.post(
            "/api/auth/register/",
            {
                "full_name": "Duplicate User",
                "email": "duplicate@example.com",
                "password": "StrongPass123!",
                "role": "CREATOR",
                "creator_display_name": "Duplicate",
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_registration_rolls_back_user_when_profile_creation_fails(self):
        with patch(
            "accounts.serializers.UserProfile.objects.create",
            side_effect=RuntimeError("profile creation failed"),
        ):
            with self.assertRaises(RuntimeError):
                self.client.post(
                    "/api/auth/register/",
                    {
                        "full_name": "Jordan Blake",
                        "email": "rollback@example.com",
                        "password": "StrongPass123!",
                        "role": "CREATOR",
                        "creator_display_name": "Jordan Blake",
                    },
                    format="json",
                    **self.headers,
                )

        self.assertFalse(User.objects.filter(email="rollback@example.com").exists())
        self.assertFalse(UserProfile.objects.filter(user__email="rollback@example.com").exists())

    def test_login_refresh_me_and_logout(self):
        user = User.objects.create_user(
            username="creator@example.com",
            email="creator@example.com",
            password="StrongPass123!",
            first_name="Creator",
            last_name="User",
        )
        UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Creator User",
        )
        login_response = self.client.post(
            "/api/auth/login/",
            {"email": "creator@example.com", "password": "StrongPass123!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(login_response.status_code, 200)
        access_token = login_response.data["access"]
        me_response = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {access_token}",
        )
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.data["role"], "CREATOR")
        refresh_response = self.client.post(
            "/api/auth/refresh/",
            {},
            format="json",
            **self.headers,
        )
        self.assertEqual(refresh_response.status_code, 200)
        logout_response = self.client.post(
            "/api/auth/logout/",
            {},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {refresh_response.data['access']}",
            **self.headers,
        )
        self.assertEqual(logout_response.status_code, 204)

    @override_settings(AUTH_COOKIE_SECURE=True, AUTH_COOKIE_SAMESITE="Lax")
    def test_login_refresh_cookie_security_attributes(self):
        User.objects.create_user(
            username="cookie@example.com",
            email="cookie@example.com",
            password="StrongPass123!",
        )
        response = self.client.post(
            "/api/auth/login/",
            {"email": "cookie@example.com", "password": "StrongPass123!"},
            format="json",
            **self.headers,
        )

        self.assertEqual(response.status_code, 200)
        cookie = response.cookies["adconnect_refresh"]
        self.assertTrue(cookie["secure"])
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["path"], "/api/auth/")

    def test_invalid_login_returns_unauthorized(self):
        response = self.client.post(
            "/api/auth/login/",
            {"email": "missing@example.com", "password": "WrongPass123!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(response.status_code, 401)

    def test_missing_refresh_session_returns_no_content(self):
        response = self.client.post(
            "/api/auth/refresh/",
            {},
            format="json",
            **self.headers,
        )
        self.assertEqual(response.status_code, 204)

    def test_existing_access_token_is_rejected_after_suspension(self):
        user = User.objects.create_user(
            username="suspended@example.com",
            email="suspended@example.com",
            password="StrongPass123!",
        )
        profile = UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Suspended Creator",
        )
        login_response = self.client.post(
            "/api/auth/login/",
            {"email": "suspended@example.com", "password": "StrongPass123!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(login_response.status_code, 200)
        access_token = login_response.data["access"]

        profile.is_suspended = True
        profile.suspended_at = timezone.now()
        profile.save(update_fields=("is_suspended", "suspended_at"))
        user.is_active = False
        user.save(update_fields=("is_active",))

        protected = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {access_token}",
        )
        self.assertIn(protected.status_code, (401, 403))

        public = self.client.get(
            "/api/campaigns/discover/",
        )
        self.assertEqual(public.status_code, 200)

        profile.is_suspended = False
        profile.suspended_at = None
        profile.save(update_fields=("is_suspended", "suspended_at"))
        user.is_active = True
        user.save(update_fields=("is_active",))
        reinstated = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {access_token}",
        )
        self.assertEqual(reinstated.status_code, 200)

    def test_creator_can_update_own_profile(self):
        user = User.objects.create_user(
            username="profile@example.com",
            email="profile@example.com",
            password="StrongPass123!",
        )
        UserProfile.objects.create(
            user=user,
            role=UserProfile.Role.CREATOR,
            creator_display_name="Old Name",
        )
        self.client.force_authenticate(user)

        response = self.client.patch(
            "/api/auth/creator/profile/",
            {
                "creator_display_name": "New Name",
                "bio": "A focused creator.",
                "categories": ["Technology"],
                "platforms": ["YouTube"],
                "audience_size": 120000,
                "starting_price": "800.00",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        user.profile.refresh_from_db()
        self.assertEqual(user.profile.creator_display_name, "New Name")
