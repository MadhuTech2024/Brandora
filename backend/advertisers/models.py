from django.contrib.auth.models import User
from django.db import models
from collaborations.storage import private_media_storage


class AdvertiserProfile(models.Model):
    class Visibility(models.TextChoices):
        PUBLIC = "PUBLIC", "Public"
        PRIVATE = "PRIVATE", "Private"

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
    logo_file = models.FileField(
        upload_to="logos/%Y/%m/%d/",
        storage=private_media_storage,
        blank=True,
    )
    categories = models.JSONField(default=list, blank=True)
    visibility = models.CharField(
        max_length=7,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
    )
    preferred_language = models.CharField(
        max_length=5,
        choices=[
            ("en", "English"),
            ("te", "Telugu"),
            ("hi", "Hindi"),
            ("ta", "Tamil"),
            ("kn", "Kannada"),
        ],
        default="en",
    )

    def __str__(self):
        return self.business_name
