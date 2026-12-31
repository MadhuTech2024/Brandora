from django.urls import path

from .views import CreatorDiscoveryView, OrganizationDiscoveryView

urlpatterns = [
    path("creators/", CreatorDiscoveryView.as_view(), name="discovery-creators"),
    path(
        "organizations/",
        OrganizationDiscoveryView.as_view(),
        name="discovery-organizations",
    ),
]
