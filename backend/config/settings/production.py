"""Production settings."""

import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403

if not AUTH_COOKIE_SECURE:  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_COOKIE_SECURE must be set to true when using production settings."
    )

DEBUG = False
if "DJANGO_EMAIL_BACKEND" not in os.environ:  # noqa: F405
    EMAIL_BACKEND = (
        "django.core.mail.backends.smtp.EmailBackend"
        if EMAIL_HOST  # noqa: F405
        else "django.core.mail.backends.dummy.EmailBackend"
    )
CSRF_TRUSTED_ORIGINS = csv_env("DJANGO_CSRF_TRUSTED_ORIGINS")  # noqa: F405
if not CSRF_TRUSTED_ORIGINS:
    raise ImproperlyConfigured(
        "DJANGO_CSRF_TRUSTED_ORIGINS must include the production frontend origin."
    )
if not CORS_ALLOWED_ORIGINS:  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_CORS_ALLOWED_ORIGINS must include the production frontend origin."
    )
if not os.getenv("DJANGO_ALLOWED_HOSTS"):
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS must be configured for production.")
if not os.getenv("DJANGO_FRONTEND_URL", "").startswith("https://"):
    raise ImproperlyConfigured(
        "DJANGO_FRONTEND_URL must be an HTTPS production frontend URL."
    )
if FRONTEND_BASE_URL not in CORS_ALLOWED_ORIGINS:  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_CORS_ALLOWED_ORIGINS must include DJANGO_FRONTEND_URL."
    )
if FRONTEND_BASE_URL not in CSRF_TRUSTED_ORIGINS:  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_CSRF_TRUSTED_ORIGINS must include DJANGO_FRONTEND_URL."
    )
if DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":  # noqa: F405
    raise ImproperlyConfigured("Production requires a PostgreSQL DATABASE_URL.")
if DATABASES["default"].get("OPTIONS", {}).get("sslmode") not in {  # noqa: F405
    "require",
    "verify-ca",
    "verify-full",
}:
    raise ImproperlyConfigured(
        "The production PostgreSQL DATABASE_URL must require SSL."
    )
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")  # noqa: F405
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
SECURE_SSL_REDIRECT = True
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
AUTH_COOKIE_SAMESITE = "None"
CSRF_COOKIE_SAMESITE = "None"
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
