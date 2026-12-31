from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db import transaction
from django.http import FileResponse
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import UserProfile
from .serializers import (
    CreatorProfileSerializer,
    LoginSerializer,
    RegistrationSerializer,
    UserSerializer,
)


def _issue_tokens(user):
    refresh = RefreshToken.for_user(user)
    profile = getattr(user, "profile", None)
    refresh["password_version"] = getattr(profile, "password_version", 0)
    return str(refresh.access_token), str(refresh)


def _set_refresh_cookie(response, refresh_token):
    response.set_cookie(
        settings.AUTH_COOKIE_NAME,
        refresh_token,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path="/api/auth/",
        max_age=settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds(),
    )


def _clear_refresh_cookie(response):
    response.delete_cookie(
        settings.AUTH_COOKIE_NAME,
        path="/api/auth/",
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def _auth_response(user, access_token, status_code=status.HTTP_200_OK):
    response = Response(
        {
            "access": access_token,
            "user": UserSerializer(user).data,
        },
        status=status_code,
    )
    return response


class CsrfTokenView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "detail": "CSRF cookie initialized",
                "csrfToken": get_token(request),
            }
        )


@method_decorator(csrf_protect, name="dispatch")
class RegistrationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        access_token, refresh_token = _issue_tokens(user)
        response = _auth_response(user, access_token, status.HTTP_201_CREATED)
        _set_refresh_cookie(response, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            username=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
        )
        if user is None:
            return Response(
                {"detail": "The email or password is incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        profile = getattr(user, "profile", None)
        if (
            not user.is_active
            or getattr(profile, "is_suspended", False)
        ):
            return Response(
                {"detail": "This account is suspended."},
                status=status.HTTP_403_FORBIDDEN,
            )

        access_token, refresh_token = _issue_tokens(user)
        response = _auth_response(user, access_token)
        _set_refresh_cookie(response, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class RefreshView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_refresh"

    def post(self, request):
        refresh_token = request.COOKIES.get(settings.AUTH_COOKIE_NAME)
        if not refresh_token:
            return Response(status=status.HTTP_204_NO_CONTENT)

        try:
            refresh = RefreshToken(refresh_token)
            user = User.objects.get(pk=refresh["user_id"])
            profile = getattr(user, "profile", None)
            if (
                not user.is_active
                or getattr(profile, "is_suspended", False)
                or refresh.get("password_version", 0)
                != getattr(profile, "password_version", 0)
            ):
                refresh.blacklist()
                response = Response(status=status.HTTP_204_NO_CONTENT)
                _clear_refresh_cookie(response)
                return response
            access_token = str(refresh.access_token)

            if settings.SIMPLE_JWT["ROTATE_REFRESH_TOKENS"]:
                refresh.blacklist()
                refresh = RefreshToken.for_user(user)
                refresh["password_version"] = getattr(
                    profile,
                    "password_version",
                    0,
                )
                refresh_token = str(refresh)
            else:
                refresh_token = str(refresh)
        except (KeyError, TokenError, User.DoesNotExist):
            response = Response(status=status.HTTP_204_NO_CONTENT)
            _clear_refresh_cookie(response)
            return response

        response = _auth_response(user, access_token)
        _set_refresh_cookie(response, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.COOKIES.get(settings.AUTH_COOKIE_NAME)
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
                pass

        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_refresh_cookie(response)
        return response


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class CreatorProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.profile.role != UserProfile.Role.CREATOR:
            return Response(
                {"detail": "Creator access is required."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(CreatorProfileSerializer(request.user).data)

    def patch(self, request):
        if request.user.profile.role != UserProfile.Role.CREATOR:
            return Response(
                {"detail": "Creator access is required."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = CreatorProfileSerializer(
            request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class CreatorProfileImageView(APIView):
    permission_classes = [IsAuthenticated]

    def _profile(self, request):
        if request.user.profile.role != UserProfile.Role.CREATOR:
            raise PermissionDenied("Creator access is required.")
        return request.user.profile

    def patch(self, request):
        profile = self._profile(request)
        uploaded = request.FILES.get("profile_image")
        if uploaded is None:
            return Response(
                {"profile_image": "Choose a JPEG, PNG, or WebP image."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from config.media_validation import validate_image_upload

        validate_image_upload(uploaded)
        if profile.profile_image:
            profile.profile_image.delete(save=False)
        profile.profile_image = uploaded
        profile.save(update_fields=("profile_image",))
        serializer = CreatorProfileSerializer(request.user, context={"request": request})
        return Response(serializer.data)

    def get(self, request):
        profile = self._profile(request)
        if not profile.profile_image:
            return Response(status=status.HTTP_404_NOT_FOUND)
        profile.profile_image.open("rb")
        return FileResponse(
            profile.profile_image,
            as_attachment=False,
            filename=profile.profile_image.name.rsplit("/", 1)[-1],
        )

    def delete(self, request):
        profile = self._profile(request)
        if profile.profile_image:
            profile.profile_image.delete(save=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProfileVisibilityView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = request.user.profile
        if profile.role == UserProfile.Role.CREATOR:
            return Response({"visibility": profile.visibility})
        if hasattr(request.user, "advertiser_profile"):
            return Response(
                {"visibility": request.user.advertiser_profile.visibility}
            )
        return Response(
            {"detail": "Visibility is only available to creator and advertiser accounts."},
            status=status.HTTP_403_FORBIDDEN,
        )

    def patch(self, request):
        visibility = request.data.get("visibility")
        if visibility not in (
            UserProfile.Visibility.PUBLIC,
            UserProfile.Visibility.PRIVATE,
        ):
            return Response(
                {"visibility": "Choose PUBLIC or PRIVATE."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        profile = request.user.profile
        if profile.role == UserProfile.Role.CREATOR:
            profile.visibility = visibility
            profile.save(update_fields=("visibility",))
            return Response({"visibility": profile.visibility})
        if profile.role == UserProfile.Role.ADVERTISER:
            advertiser_profile = getattr(request.user, "advertiser_profile", None)
            if advertiser_profile is None:
                from advertisers.models import AdvertiserProfile

                advertiser_profile = AdvertiserProfile.objects.create(
                    user=request.user,
                    business_name=request.user.profile.organization_name
                    or request.user.email,
                    preferred_language=profile.preferred_language,
                )
            advertiser_profile.visibility = visibility
            advertiser_profile.save(update_fields=("visibility",))
            return Response({"visibility": advertiser_profile.visibility})
        return Response(
            {"detail": "Visibility is only available to creator and advertiser accounts."},
            status=status.HTTP_403_FORBIDDEN,
        )


class LanguagePreferenceSerializer(serializers.Serializer):
    preferred_language = serializers.ChoiceField(
        choices=("en", "te", "hi", "ta", "kn"),
    )


class LanguagePreferenceView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        serializer = LanguagePreferenceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        language = serializer.validated_data["preferred_language"]
        with transaction.atomic():
            profile = UserProfile.objects.select_for_update().get(user=request.user)
            profile.preferred_language = language
            profile.save(update_fields=("preferred_language",))
            request.user.profile = profile

            advertiser_profile = getattr(request.user, "advertiser_profile", None)
            if advertiser_profile is not None:
                advertiser_profile.preferred_language = language
                advertiser_profile.save(update_fields=("preferred_language",))

        return Response(UserSerializer(request.user).data)
