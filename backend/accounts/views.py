from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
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
        get_token(request)
        return Response({"detail": "CSRF cookie initialized"})


@method_decorator(csrf_protect, name="dispatch")
class RegistrationView(APIView):
    permission_classes = [AllowAny]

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

        access_token, refresh_token = _issue_tokens(user)
        response = _auth_response(user, access_token)
        _set_refresh_cookie(response, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.COOKIES.get(settings.AUTH_COOKIE_NAME)
        if not refresh_token:
            return Response(status=status.HTTP_204_NO_CONTENT)

        try:
            refresh = RefreshToken(refresh_token)
            user = User.objects.get(pk=refresh["user_id"])
            access_token = str(refresh.access_token)

            if settings.SIMPLE_JWT["ROTATE_REFRESH_TOKENS"]:
                refresh.blacklist()
                refresh = RefreshToken.for_user(user)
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
