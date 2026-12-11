from django.contrib.auth.models import User
from django.db import models


class UserProfile(models.Model):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        ADVERTISER = "ADVERTISER", "Advertiser"
        CREATOR = "CREATOR", "Creator"

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    role = models.CharField(max_length=20, choices=Role.choices)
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

    def __str__(self):
        return f"{self.user.email} ({self.role})"
