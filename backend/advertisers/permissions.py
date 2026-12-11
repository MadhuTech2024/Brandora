from rest_framework.permissions import BasePermission

from accounts.models import UserProfile


class IsAdvertiser(BasePermission):
    message = "Advertiser access is required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "profile", None)
            and request.user.profile.role == UserProfile.Role.ADVERTISER
        )
