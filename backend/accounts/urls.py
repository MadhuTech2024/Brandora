from django.urls import path

from .views import (
    CsrfTokenView,
    CurrentUserView,
    CreatorProfileView,
    LoginView,
    LogoutView,
    RefreshView,
    RegistrationView,
)

urlpatterns = [
    path("csrf/", CsrfTokenView.as_view(), name="auth-csrf"),
    path("register/", RegistrationView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("creator/profile/", CreatorProfileView.as_view(), name="creator-profile"),
]
