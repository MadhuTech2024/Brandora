import logging
import smtplib
from binascii import Error as Base64Error

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

logger = logging.getLogger(__name__)
token_generator = PasswordResetTokenGenerator()
RESET_REQUEST_RESPONSE = {
    "detail": (
        "If an account exists for this email, password reset instructions "
        "will be sent."
    )
}


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetIdentitySerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    new_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    def validate_new_password(self, value):
        try:
            validate_password(value, user=self.context["user"])
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return value


def _email_delivery_configured():
    backend = getattr(settings, "EMAIL_BACKEND", "")
    if backend == "django.core.mail.backends.dummy.EmailBackend":
        return False
    if backend == "django.core.mail.backends.smtp.EmailBackend" and not getattr(
        settings, "EMAIL_HOST", ""
    ):
        return False
    return True


def _send_reset_email(user, uid, token):
    reset_url = (
        f"{settings.FRONTEND_BASE_URL}/reset-password/"
        f"{uid}/{token}"
    )
    send_mail(
        subject="Reset your Brandora password",
        message=(
            "A password reset was requested for your Brandora account. "
            "Use the link below within one hour to choose a new password. "
            "If you did not request this change, you can ignore this email.\n\n"
            f"{reset_url}"
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetRequestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_request"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            email__iexact=serializer.validated_data["email"],
            is_active=True,
        ).first()
        profile = getattr(user, "profile", None) if user else None
        if user and profile and user.has_usable_password():
            if not _email_delivery_configured():
                logger.warning(
                    "Password reset requested while email delivery is unconfigured."
                )
            else:
                uid = urlsafe_base64_encode(force_bytes(user.pk))
                token = token_generator.make_token(user)
                try:
                    _send_reset_email(user, uid, token)
                except (OSError, smtplib.SMTPException):
                    logger.error("Password reset email delivery failed.")
        return Response(RESET_REQUEST_RESPONSE, status=status.HTTP_202_ACCEPTED)


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetConfirmView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        identity = PasswordResetIdentitySerializer(data=request.data)
        identity.is_valid(raise_exception=True)
        try:
            user_id = force_str(urlsafe_base64_decode(identity.validated_data["uid"]))
            user = User.objects.select_related("profile").get(
                pk=user_id,
                is_active=True,
            )
        except (
            User.DoesNotExist,
            ValueError,
            TypeError,
            UnicodeDecodeError,
            Base64Error,
        ):
            return Response(
                {"detail": "This password reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = getattr(user, "profile", None)
        token = identity.validated_data["token"]
        if profile is None or not token_generator.check_token(user, token):
            return Response(
                {"detail": "This password reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PasswordResetConfirmSerializer(
            data={"new_password": request.data.get("new_password")},
            context={"user": user},
        )
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=user.pk)
            profile = user.profile
            if not token_generator.check_token(user, token):
                return Response(
                    {"detail": "This password reset link is invalid or has expired."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=("password",))
            profile.password_version += 1
            profile.save(update_fields=("password_version",))

        return Response({"detail": "Your password has been reset."})
