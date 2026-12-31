"""Development settings."""

import os
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403


def local_database_config():
    """Return an isolated SQLite or explicitly configured loopback PostgreSQL database."""
    local_database_url = os.getenv("DJANGO_LOCAL_DATABASE_URL")
    if not local_database_url:
        return {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR.parent / "db.sqlite3",  # noqa: F405
        }

    parsed = urlparse(local_database_url)
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise ImproperlyConfigured(
            "DJANGO_LOCAL_DATABASE_URL must use postgres or postgresql."
        )
    host = (parsed.hostname or "").lower()
    if host not in {"localhost", "127.0.0.1", "::1"}:
        raise ImproperlyConfigured(
            "DJANGO_LOCAL_DATABASE_URL must use a loopback database host."
        )

    query_options = {
        key: values[-1]
        for key, values in parse_qs(parsed.query).items()
        if values
    }
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(parsed.path.lstrip("/")),
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname or "",
        "PORT": parsed.port or 5432,
        "OPTIONS": query_options,
    }


DATABASES = {"default": local_database_config()}

DEBUG = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS  # noqa: F405
