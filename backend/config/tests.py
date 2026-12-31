import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

from django.db import DatabaseError
from django.test import TestCase
from django.urls import reverse


class HealthCheckTests(TestCase):
    def test_health_check_returns_ok(self):
        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_csrf_endpoint_returns_token_for_cross_origin_clients(self):
        response = self.client.get("/api/auth/csrf/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["csrfToken"])
        self.assertIn("csrftoken", response.cookies)

    def test_readiness_check_confirms_database_access(self):
        response = self.client.get("/api/ready/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ready"})

    @patch("config.views.connection.cursor", side_effect=DatabaseError)
    def test_readiness_check_reports_database_unavailable(self, _cursor):
        response = self.client.get("/api/ready/")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})


class AuthCookieSettingsTests(TestCase):
    backend_dir = Path(__file__).resolve().parents[1]

    def subprocess_environment(self):
        environment = os.environ.copy()
        existing_pythonpath = environment.get("PYTHONPATH")
        environment["PYTHONPATH"] = (
            str(self.backend_dir)
            if not existing_pythonpath
            else os.pathsep.join((str(self.backend_dir), existing_pythonpath))
        )
        return environment

    def run_settings_process(self, settings_module, cookie_secure):
        environment = self.subprocess_environment()
        environment.update(
            {
                "DJANGO_SETTINGS_MODULE": settings_module,
                "DJANGO_SECRET_KEY": "unit-test-only-not-a-secret",
                "DJANGO_DATABASE_URL": (
                    "postgresql://localhost/brandora_test?sslmode=require"
                ),
                "DJANGO_COOKIE_SECURE": cookie_secure,
                "DJANGO_CSRF_TRUSTED_ORIGINS": "https://example.test",
                "DJANGO_ALLOWED_HOSTS": "api.example.test",
                "DJANGO_CORS_ALLOWED_ORIGINS": "https://example.test",
                "DJANGO_FRONTEND_URL": "https://example.test",
                "DJANGO_EMAIL_HOST": "smtp.example.test",
                "DJANGO_EMAIL_BACKEND": (
                    "django.core.mail.backends.smtp.EmailBackend"
                ),
                "DJANGO_DEFAULT_FROM_EMAIL": "no-reply@example.test",
            }
        )
        return subprocess.run(
            [
                sys.executable,
                "-c",
                (
                    "from django.conf import settings; "
                    "print(f'{settings.DEBUG}:{settings.AUTH_COOKIE_SECURE}:'"
                    "f'{settings.AUTH_COOKIE_SAMESITE}:'"
                    "f'{settings.CSRF_COOKIE_SAMESITE}')"
                ),
            ],
            cwd=self.backend_dir,
            env=environment,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )

    def run_database_settings_process(self, extra_environment=None):
        environment = self.subprocess_environment()
        environment.update(
            {
                "DJANGO_SETTINGS_MODULE": "config.settings.development",
                "DJANGO_SECRET_KEY": "unit-test-only-not-a-secret",
                "DJANGO_COOKIE_SECURE": "false",
                "DJANGO_DATABASE_URL": "postgresql://example.test/should_not_be_used",
            }
        )
        if extra_environment:
            environment.update(extra_environment)
        return subprocess.run(
            [
                sys.executable,
                "-c",
                (
                    "from django.conf import settings; "
                    "db=settings.DATABASES['default']; "
                    "print(db['ENGINE']); "
                    "print(db.get('HOST', '')); "
                    "print(db.get('NAME', ''))"
                ),
            ],
            cwd=self.backend_dir,
            env=environment,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )

    def test_production_requires_explicit_secure_cookie_setting(self):
        for value in ("", "false"):
            with self.subTest(value=value):
                result = self.run_settings_process(
                    "config.settings.production",
                    value,
                )

                self.assertNotEqual(result.returncode, 0)
                self.assertIn(
                    "DJANGO_COOKIE_SECURE must be set to true",
                    result.stderr,
                )

    def test_production_accepts_secure_cookie_setting(self):
        result = self.run_settings_process(
            "config.settings.production",
            "true",
        )

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "False:True:None:None")

    def test_production_starts_without_smtp_configuration(self):
        environment = self.subprocess_environment()
        environment.update(
            {
                "DJANGO_SETTINGS_MODULE": "config.settings.production",
                "DJANGO_SECRET_KEY": "unit-test-only-not-a-secret",
                "DJANGO_DATABASE_URL": (
                    "postgresql://localhost/brandora_test?sslmode=require"
                ),
                "DJANGO_COOKIE_SECURE": "true",
                "DJANGO_CSRF_TRUSTED_ORIGINS": "https://example.test",
                "DJANGO_ALLOWED_HOSTS": "api.example.test",
                "DJANGO_CORS_ALLOWED_ORIGINS": "https://example.test",
                "DJANGO_FRONTEND_URL": "https://example.test",
            }
        )
        result = subprocess.run(
            [
                sys.executable,
                "-c",
                "from django.conf import settings; print(settings.EMAIL_BACKEND)",
            ],
            cwd=self.backend_dir,
            env=environment,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(
            result.stdout.strip(),
            "django.core.mail.backends.dummy.EmailBackend",
        )

    def test_development_can_use_http_with_default_insecure_cookie(self):
        result = self.run_settings_process(
            "config.settings.development",
            "false",
        )

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "True:False:Lax:Lax")

    def test_development_defaults_to_isolated_sqlite(self):
        result = self.run_database_settings_process()

        self.assertEqual(result.returncode, 0, result.stderr)
        lines = result.stdout.strip().splitlines()
        self.assertEqual(lines[0], "django.db.backends.sqlite3")
        self.assertIn("db.sqlite3", str(lines[-1]))

    def test_development_accepts_only_loopback_postgresql(self):
        result = self.run_database_settings_process(
            {
                "DJANGO_LOCAL_DATABASE_URL":
                "postgresql://local-user@127.0.0.1:5432/brandora_dev",
            }
        )

        self.assertEqual(result.returncode, 0, result.stderr)
        lines = result.stdout.strip().splitlines()
        self.assertEqual(lines[0], "django.db.backends.postgresql")
        self.assertEqual(lines[1], "127.0.0.1")

    def test_development_rejects_remote_local_database_url(self):
        result = self.run_database_settings_process(
            {
                "DJANGO_LOCAL_DATABASE_URL":
                "postgresql://local-user@db.example.test/brandora_dev",
            }
        )

        self.assertNotEqual(result.returncode, 0)
        self.assertIn(
            "DJANGO_LOCAL_DATABASE_URL must use a loopback database host",
            result.stderr,
        )
