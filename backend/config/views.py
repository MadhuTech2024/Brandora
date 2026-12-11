"""Project-level API views."""

from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """Report whether the API process is available."""

    def get(self, request):
        return Response({"status": "ok"})
