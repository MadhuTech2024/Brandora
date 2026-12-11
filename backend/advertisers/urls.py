from django.urls import path

from .views import AdvertiserProfileView

urlpatterns = [
    path("profile/", AdvertiserProfileView.as_view(), name="advertiser-profile"),
]
