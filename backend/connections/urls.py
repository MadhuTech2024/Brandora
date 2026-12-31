from django.urls import path

from .views import (
    ConnectionActionView,
    ConnectionRequestCreateView,
    ConnectionRequestListView,
    ConnectionStatusView,
    DisconnectConnectionView,
    PublicCreatorProfileView,
    PublicOrganizationProfileView,
)

urlpatterns = [
    path("", ConnectionRequestListView.as_view(), name="connection-list"),
    path("requests/", ConnectionRequestCreateView.as_view(), name="connection-request-create"),
    path("requests/<int:pk>/<str:action>/", ConnectionActionView.as_view(), name="connection-action"),
    path("<int:pk>/", DisconnectConnectionView.as_view(), name="connection-disconnect"),
    path("status/<int:user_id>/", ConnectionStatusView.as_view(), name="connection-status"),
    path("profiles/creator/<int:creator_id>/", PublicCreatorProfileView.as_view(), name="public-creator-profile"),
    path("profiles/organization/<int:organization_id>/", PublicOrganizationProfileView.as_view(), name="public-organization-profile"),
]
