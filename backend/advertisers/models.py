from django.contrib.auth.models import User
from django.db import models


class AdvertiserProfile(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="advertiser_profile",
    )
    business_name = models.CharField(max_length=150)
    contact_name = models.CharField(max_length=150, blank=True)
    business_email = models.EmailField(blank=True)
    website = models.URLField(blank=True)
    industry = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=150, blank=True)
    logo_url = models.URLField(blank=True)

    def __str__(self):
        return self.business_name
