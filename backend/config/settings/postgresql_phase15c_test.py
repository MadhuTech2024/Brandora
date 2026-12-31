"""Disposable loopback PostgreSQL settings for Phase 15C verification."""

from .postgresql_test import *  # noqa: F403

DATABASES["default"]["NAME"] = "brandora_phase15c_test"
DATABASES["default"]["TEST"]["NAME"] = "test_brandora_phase15c_test"
DATABASES["default"]["CONN_MAX_AGE"] = 60
