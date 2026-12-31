from accounts.models import UserProfile
from collaborations.models import PortfolioItem

from .models import Connection


def get_profile_visibility(user):
    if not getattr(user, "profile", None):
        return UserProfile.Visibility.PRIVATE
    if user.profile.role == UserProfile.Role.CREATOR:
        return user.profile.visibility
    if hasattr(user, "advertiser_profile"):
        return user.advertiser_profile.visibility
    return UserProfile.Visibility.PRIVATE


def is_approved_connection(requester, profile_owner):
    if not requester or not requester.is_authenticated or requester.pk == profile_owner.pk:
        return False
    return Connection.objects.filter(status=Connection.Status.ACCEPTED).filter(
        requester=requester,
        recipient=profile_owner,
    ).exists() or Connection.objects.filter(
        status=Connection.Status.ACCEPTED,
        requester=profile_owner,
        recipient=requester,
    ).exists()


def is_profile_owner(requester, profile_owner):
    return bool(
        requester
        and requester.is_authenticated
        and requester.pk == profile_owner.pk
    )


def can_view_profile(requester, profile_owner):
    return (
        get_profile_visibility(profile_owner) == UserProfile.Visibility.PUBLIC
        or is_profile_owner(requester, profile_owner)
        or is_approved_connection(requester, profile_owner)
    )


def can_view_portfolio_item(requester, item):
    if not item.is_private:
        return True
    return (
        is_profile_owner(requester, item.creator)
        or is_approved_connection(requester, item.creator)
    )


def visible_portfolio_items(requester, creator):
    queryset = PortfolioItem.objects.filter(creator=creator)
    if is_profile_owner(requester, creator):
        return queryset
    if is_approved_connection(requester, creator):
        return queryset
    return queryset.filter(is_private=False)
