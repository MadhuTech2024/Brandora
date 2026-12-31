from django.urls import path

from .views import AdvertiserLogoView, AdvertiserProfileView

urlpatterns = [
    path("profile/", AdvertiserProfileView.as_view(), name="advertiser-profile"),
    path("profile/logo/", AdvertiserLogoView.as_view(), name="advertiser-logo"),
]
