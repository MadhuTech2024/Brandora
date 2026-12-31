"""Disposable loopback PostgreSQL settings for Phase 15B."""

from .development import *  # noqa: F403

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": "brandora_phase15b_test",
        "USER": "postgres",
        "PASSWORD": "",
        "HOST": "127.0.0.1",
        "PORT": "55432",
        "CONN_MAX_AGE": 0,
        "CONN_HEALTH_CHECKS": True,
        "TEST": {
            "NAME": "test_brandora_phase15b_test",
        },
    }
}
