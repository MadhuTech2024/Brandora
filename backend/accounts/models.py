from django.contrib.auth.models import User
from django.db import models
from collaborations.storage import private_media_storage


class UserProfile(models.Model):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        ADVERTISER = "ADVERTISER", "Advertiser"
        CREATOR = "CREATOR", "Creator"

    class Visibility(models.TextChoices):
        PUBLIC = "PUBLIC", "Public"
        PRIVATE = "PRIVATE", "Private"

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    role = models.CharField(max_length=20, choices=Role.choices)
    visibility = models.CharField(
        max_length=7,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
    )
    organization_name = models.CharField(max_length=150, blank=True)
    creator_display_name = models.CharField(max_length=150, blank=True)
    bio = models.TextField(blank=True)
    location = models.CharField(max_length=150, blank=True)
    categories = models.JSONField(default=list, blank=True)
    platforms = models.JSONField(default=list, blank=True)
    audience_size = models.PositiveIntegerField(default=0)
    starting_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
    )
    image_url = models.URLField(blank=True)
    profile_image = models.FileField(
        upload_to="profiles/%Y/%m/%d/",
        storage=private_media_storage,
        blank=True,
    )
    niche = models.CharField(max_length=150, blank=True)
    skills = models.JSONField(default=list, blank=True)
    languages = models.JSONField(default=list, blank=True)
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
    is_suspended = models.BooleanField(default=False)
    suspended_at = models.DateTimeField(null=True, blank=True)
    suspension_reason = models.CharField(max_length=500, blank=True)
    password_version = models.PositiveBigIntegerField(default=0)

    def __str__(self):
        return f"{self.user.email} ({self.role})"
