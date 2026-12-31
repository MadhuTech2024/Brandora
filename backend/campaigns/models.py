from django.contrib.auth.models import User
from django.db import models
from django.db.models import Q
from collaborations.storage import private_media_storage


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
    max_creators = models.PositiveIntegerField(null=True, blank=True)
    deliverable_requirements = models.TextField(blank=True)
    guidelines = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    is_published = models.BooleanField(default=False)
    is_moderation_restricted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("advertiser", "status"))]
        constraints = [
            models.CheckConstraint(
                condition=Q(max_creators__isnull=True) | Q(max_creators__gte=1),
                name="campaign_max_creators_positive",
            )
        ]

    def __str__(self):
        return self.title


class CampaignMedia(models.Model):
    campaign = models.ForeignKey(
        Campaign,
        on_delete=models.CASCADE,
        related_name="product_images",
    )
    media_file = models.FileField(
        upload_to="campaigns/%Y/%m/%d/",
        storage=private_media_storage,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("created_at", "pk")


class CampaignApplication(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    campaign = models.ForeignKey(
        Campaign,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    creator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="campaign_applications",
    )
    proposal_message = models.TextField()
    proposed_compensation = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
    )
    portfolio_items = models.ManyToManyField(
        "collaborations.PortfolioItem",
        blank=True,
        related_name="campaign_applications",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    resulting_collaboration = models.OneToOneField(
        "collaborations.CollaborationRequest",
        on_delete=models.PROTECT,
        related_name="source_application",
        null=True,
        blank=True,
    )
    decision_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    withdrawn_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(
                fields=("creator", "status", "-created_at"),
                name="camp_app_creator_status_idx",
            ),
            models.Index(
                fields=("campaign", "status", "-created_at"),
                name="camp_app_campaign_status_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("campaign", "creator"),
                name="uniq_campaign_creator_app",
            ),
            models.CheckConstraint(
                condition=(
                    Q(proposed_compensation__isnull=True)
                    | Q(proposed_compensation__gte=0)
                ),
                name="campaign_app_comp_nonneg",
            ),
        ]


class CampaignApplicationHistory(models.Model):
    application = models.ForeignKey(
        CampaignApplication,
        on_delete=models.PROTECT,
        related_name="history",
    )
    previous_status = models.CharField(
        max_length=10,
        choices=CampaignApplication.Status.choices,
        null=True,
        blank=True,
    )
    new_status = models.CharField(
        max_length=10,
        choices=CampaignApplication.Status.choices,
    )
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        related_name="campaign_application_actions",
        null=True,
    )
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("created_at", "pk")
        constraints = [
            models.UniqueConstraint(
                fields=("application", "new_status"),
                name="uniq_campaign_app_history_status",
            )
        ]
