"""Test settings."""

from .development import *  # noqa: F403

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_RATES": {
        **REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],  # noqa: F405
        "auth_register": "1000/minute",
        "auth_login": "1000/minute",
        "auth_refresh": "1000/minute",
        "password_reset_request": "1000/minute",
        "password_reset_confirm": "1000/minute",
        "conversation_create": "1000/minute",
        "messaging_write": "1000/minute",
        "messaging_attachment": "1000/minute",
        "messaging_read": "1000/minute",
    },
}
