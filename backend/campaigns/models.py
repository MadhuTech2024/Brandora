from django.contrib.auth.models import User
from django.db import models


class Campaign(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    advertiser = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="campaigns",
    )
    title = models.CharField(max_length=180)
    description = models.TextField()
    objective = models.CharField(max_length=180)
    category = models.CharField(max_length=100)
    target_audience = models.CharField(max_length=250)
    platforms = models.JSONField(default=list)
    budget = models.DecimalField(max_digits=12, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField()
    deliverable_requirements = models.TextField(blank=True)
    guidelines = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("advertiser", "status"))]

    def __str__(self):
        return self.title
