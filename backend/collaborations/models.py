from django.contrib.auth.models import User
from django.db import models

from .storage import private_media_storage

from campaigns.models import Campaign


class SavedCreator(models.Model):
    advertiser = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="saved_creators",
    )
    creator = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="saved_by",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("advertiser", "creator"),
                name="unique_advertiser_saved_creator",
            )
        ]
        ordering = ("-created_at",)


class CollaborationRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        SUBMITTED = "SUBMITTED", "Submitted"
        REVISION_REQUESTED = "REVISION_REQUESTED", "Revision requested"
        COMPLETED = "COMPLETED", "Completed"

    advertiser = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="collaboration_requests",
    )
    creator = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="received_collaboration_requests",
    )
    campaign = models.ForeignKey(
        Campaign,
        on_delete=models.CASCADE,
        related_name="collaborations",
    )
    proposed_deliverables = models.TextField()
    message = models.TextField(blank=True)
    budget = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("advertiser", "status"))]
        constraints = [
            models.UniqueConstraint(
                fields=("creator", "campaign"),
                condition=~models.Q(status__in=("REJECTED", "COMPLETED")),
                name="uniq_active_creator_campaign",
            )
        ]


class Deliverable(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SUBMITTED = "SUBMITTED", "Submitted"
        APPROVED = "APPROVED", "Approved"
        REVISION_REQUESTED = "REVISION_REQUESTED", "Revision requested"
        RESUBMITTED = "RESUBMITTED", "Resubmitted"
        REJECTED = "REJECTED", "Rejected"

    collaboration = models.ForeignKey(
        CollaborationRequest,
        on_delete=models.CASCADE,
        related_name="deliverables",
    )
    title = models.CharField(max_length=180)
    deliverable_type = models.CharField(max_length=100)
    content_url = models.URLField(blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    review_notes = models.TextField(blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    resubmitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-submitted_at",)


class PortfolioItem(models.Model):
    creator = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="portfolio_items",
    )
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100)
    platform = models.CharField(max_length=100, blank=True)
    external_url = models.URLField(blank=True)
    image_url = models.URLField(blank=True)
    is_private = models.BooleanField(default=False)
    is_published = models.BooleanField(default=False)
    source_deliverable = models.ForeignKey(
        "Deliverable",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="portfolio_items",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    media_file = models.FileField(
        upload_to="portfolio/%Y/%m/%d/",
        storage=private_media_storage,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
