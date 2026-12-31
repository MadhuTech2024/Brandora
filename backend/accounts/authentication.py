from rest_framework_simplejwt.authentication import JWTAuthentication
from django.contrib.auth.models import AnonymousUser
from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.settings import api_settings


class SuspendedSafeJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        try:
            user_id = validated_token[api_settings.USER_ID_CLAIM]
        except KeyError:
            return None
        try:
            user_model = get_user_model()
            return user_model._default_manager.get(
                **{api_settings.USER_ID_FIELD: user_id}
            )
        except (user_model.DoesNotExist, KeyError):
            return None

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None
        raw_token = self.get_raw_token(header)
        if raw_token is None:
            return None
        validated_token = self.get_validated_token(raw_token)
        user = self.get_user(validated_token)
        if user is None:
            return None
        profile = getattr(user, "profile", None)
        if (
            not user.is_active
            or getattr(profile, "is_suspended", False)
        ):
            return AnonymousUser(), None
        if validated_token.get("password_version", 0) != getattr(
            profile,
            "password_version",
            0,
        ):
            raise AuthenticationFailed("Authentication credentials were invalidated.")
        return user, validated_token
