from django.contrib.auth.models import User
from django.test import TestCase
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
