from django.urls import path

from .views import (
    CsrfTokenView,
    CurrentUserView,
    CreatorProfileView,
    LoginView,
    LogoutView,
    RefreshView,
    RegistrationView,
    LanguagePreferenceView,
    ProfileVisibilityView,
    CreatorProfileImageView,
)
from .password_reset import PasswordResetConfirmView, PasswordResetRequestView

urlpatterns = [
    path("csrf/", CsrfTokenView.as_view(), name="auth-csrf"),
    path("register/", RegistrationView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path(
        "password-reset/request/",
        PasswordResetRequestView.as_view(),
        name="auth-password-reset-request",
    ),
    path(
        "password-reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("creator/profile/", CreatorProfileView.as_view(), name="creator-profile"),
    path(
        "creator/profile/image/",
        CreatorProfileImageView.as_view(),
        name="creator-profile-image",
    ),
    path("profile/visibility/", ProfileVisibilityView.as_view(), name="profile-visibility"),
    path(
        "profile/language/",
        LanguagePreferenceView.as_view(),
        name="profile-language",
    ),
]
