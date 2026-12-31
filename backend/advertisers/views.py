from django.db import transaction
from django.http import FileResponse
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status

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
                "preferred_language": request.user.profile.preferred_language,
            },
        )
        return profile

    def _sync_language(self, request, serializer):
        language = serializer.validated_data.get("preferred_language")
        if language is None:
            return
        profile = request.user.profile
        profile.preferred_language = language
        profile.save(update_fields=("preferred_language",))

    def get(self, request):
        return Response(AdvertiserProfileSerializer(self._get_profile(request)).data)

    @transaction.atomic
    def put(self, request):
        serializer = AdvertiserProfileSerializer(
            self._get_profile(request),
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        self._sync_language(request, serializer)
        return Response(serializer.data)

    @transaction.atomic
    def patch(self, request):
        serializer = AdvertiserProfileSerializer(
            self._get_profile(request),
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        self._sync_language(request, serializer)
        return Response(serializer.data)


class AdvertiserLogoView(APIView):
    permission_classes = [IsAdvertiser]

    def get_profile(self, request):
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
        profile = self.get_profile(request)
        if not profile.logo_file:
            return Response(status=status.HTTP_404_NOT_FOUND)
        profile.logo_file.open("rb")
        return FileResponse(
            profile.logo_file,
            as_attachment=False,
            filename=profile.logo_file.name.rsplit("/", 1)[-1],
        )

    def patch(self, request):
        profile = self.get_profile(request)
        uploaded = request.FILES.get("logo_file")
        if uploaded is None:
            return Response(
                {"logo_file": "Choose a JPEG, PNG, or WebP image."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from config.media_validation import validate_image_upload

        validate_image_upload(uploaded)
        if profile.logo_file:
            profile.logo_file.delete(save=False)
        profile.logo_file = uploaded
        profile.save(update_fields=("logo_file",))
        serializer = AdvertiserProfileSerializer(profile, context={"request": request})
        return Response(serializer.data)

    def delete(self, request):
        profile = self.get_profile(request)
        if profile.logo_file:
            profile.logo_file.delete(save=True)
        return Response(status=status.HTTP_204_NO_CONTENT)
