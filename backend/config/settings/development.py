"""Development settings."""

from .base import *  # noqa: F403

DEBUG = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS  # noqa: F405
