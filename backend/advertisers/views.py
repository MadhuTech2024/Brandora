from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AdvertiserProfile
from .permissions import IsAdvertiser
from .serializers import AdvertiserProfileSerializer


class AdvertiserProfileView(APIView):
    permission_classes = [IsAdvertiser]

    def _get_profile(self, request):
        profile, _ = AdvertiserProfile.objects.get_or_create(
            user=request.user,
            defaults={
                "business_name": request.user.profile.organization_name
                or request.user.email,
                "contact_name": request.user.get_full_name(),
                "business_email": request.user.email,
            },
        )
        return profile

    def get(self, request):
        return Response(AdvertiserProfileSerializer(self._get_profile(request)).data)

    def put(self, request):
        serializer = AdvertiserProfileSerializer(
            self._get_profile(request),
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def patch(self, request):
        serializer = AdvertiserProfileSerializer(
            self._get_profile(request),
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
