import datetime
from unittest.mock import patch
from urllib.parse import urlparse

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils.http import urlsafe_base64_encode
from django.utils.encoding import force_bytes
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.test import APIClient

from .models import UserProfile
from .password_reset import token_generator


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_BASE_URL="https://brandora.example.test",
)
class PasswordResetTests(TestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.get("/api/auth/csrf/")
        self.headers = {
            "HTTP_X_CSRFTOKEN": self.client.cookies["csrftoken"].value,
        }

    def create_user(self, email):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="OriginalPassword_245!",
        )
        UserProfile.objects.create(user=user, role=UserProfile.Role.CREATOR)
        return user

    def request_reset(self, email):
        return self.client.post(
            "/api/auth/password-reset/request/",
            {"email": email},
            format="json",
            **self.headers,
        )

    def confirm_reset(self, uid, token, password="ReplacementPassword_351!"):
        return self.client.post(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": password},
            format="json",
            **self.headers,
        )

    def test_request_response_does_not_disclose_account_existence(self):
        self.create_user("known@example.test")
        known = self.request_reset("known@example.test")
        unknown = self.request_reset("unknown@example.test")

        self.assertEqual(known.status_code, 202)
        self.assertEqual(unknown.status_code, 202)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)

    def test_reset_expires_and_cannot_be_used_for_another_account(self):
        first_user = self.create_user("first@example.test")
        second_user = self.create_user("second@example.test")
        first_uid = urlsafe_base64_encode(force_bytes(first_user.pk))
        second_uid = urlsafe_base64_encode(force_bytes(second_user.pk))
        first_token = token_generator.make_token(first_user)

        wrong_account = self.confirm_reset(second_uid, first_token)
        self.assertEqual(wrong_account.status_code, 400)
        self.assertTrue(second_user.check_password("OriginalPassword_245!"))

        later = datetime.datetime.now() + datetime.timedelta(hours=2)
        with patch.object(token_generator, "_now", return_value=later):
            expired = self.confirm_reset(first_uid, first_token)
        self.assertEqual(expired.status_code, 400)
        self.assertTrue(first_user.check_password("OriginalPassword_245!"))

    def test_invalid_token_is_rejected(self):
        user = self.create_user("invalid@example.test")
        uid = urlsafe_base64_encode(force_bytes(user.pk))

        response = self.confirm_reset(uid, "invalid-token")

        self.assertEqual(response.status_code, 400)
        self.assertTrue(user.check_password("OriginalPassword_245!"))

    def test_successful_reset_is_single_use_and_invalidates_sessions(self):
        user = self.create_user("reset@example.test")
        login = self.client.post(
            "/api/auth/login/",
            {"email": user.email, "password": "OriginalPassword_245!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(login.status_code, 200)
        old_access = login.data["access"]

        self.assertEqual(self.request_reset(user.email).status_code, 202)
        reset_url = mail.outbox[0].body.splitlines()[-1]
        uid, token = urlparse(reset_url).path.rstrip("/").split("/")[-2:]

        reset = self.confirm_reset(uid, token)
        self.assertEqual(reset.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password("ReplacementPassword_351!"))
        self.assertEqual(user.profile.password_version, 1)

        old_access_response = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {old_access}",
        )
        self.assertIn(old_access_response.status_code, (401, 403))
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh/",
                {},
                format="json",
                **self.headers,
            ).status_code,
            204,
        )

        reused = self.confirm_reset(uid, token)
        self.assertEqual(reused.status_code, 400)
        new_login = self.client.post(
            "/api/auth/login/",
            {"email": user.email, "password": "ReplacementPassword_351!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(new_login.status_code, 200)

    def test_rotated_refresh_tokens_keep_password_version(self):
        user = self.create_user("rotated@example.test")
        user.profile.password_version = 1
        user.profile.save(update_fields=("password_version",))
        login = self.client.post(
            "/api/auth/login/",
            {"email": user.email, "password": "OriginalPassword_245!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(login.status_code, 200)

        first_refresh = self.client.post(
            "/api/auth/refresh/",
            {},
            format="json",
            **self.headers,
        )
        self.assertEqual(first_refresh.status_code, 200)
        second_refresh = self.client.post(
            "/api/auth/refresh/",
            {},
            format="json",
            **self.headers,
        )
        self.assertEqual(second_refresh.status_code, 200)

    def test_reset_requests_are_rate_limited(self):
        with patch.dict(
            ScopedRateThrottle.THROTTLE_RATES,
            {"password_reset_request": "1/minute"},
        ):
            cache.clear()
            first = self.request_reset("unknown@example.test")
            second = self.request_reset("unknown@example.test")

        self.assertEqual(first.status_code, 202)
        self.assertEqual(second.status_code, 429)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.dummy.EmailBackend",
        EMAIL_HOST="",
    )
    def test_reset_request_handles_unconfigured_email_safely(self):
        user = self.create_user("existing@example.test")
        existing = self.request_reset(user.email)
        unknown = self.request_reset("unknown@example.test")

        self.assertEqual(existing.status_code, 202)
        self.assertEqual(unknown.status_code, 202)
        self.assertEqual(existing.data, unknown.data)
        self.assertEqual(len(mail.outbox), 0)
