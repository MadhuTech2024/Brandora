"""Project-level API views."""

import logging

from django.db import DatabaseError, connection
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class HealthCheckView(APIView):
    """Report whether the API process is available."""

    def get(self, request):
        return Response({"status": "ok"})


class ReadinessCheckView(APIView):
    """Report whether the API can reach its configured database."""

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except DatabaseError:
            logger.error("Readiness check failed because the database is unavailable.")
            return Response(
                {"status": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ready"})
