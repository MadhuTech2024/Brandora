from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Review(models.Model):
    class ReviewerRole(models.TextChoices):
        CREATOR = "CREATOR", "Creator"
        ADVERTISER = "ADVERTISER", "Advertiser"

    class ModerationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PUBLISHED = "PUBLISHED", "Published"
        HIDDEN = "HIDDEN", "Hidden"

    collaboration = models.ForeignKey(
        "collaborations.CollaborationRequest",
        on_delete=models.PROTECT,
        related_name="reviews",
    )
    reviewer = models.ForeignKey(
        "auth.User",
        on_delete=models.CASCADE,
        related_name="submitted_reviews",
    )
    reviewee = models.ForeignKey(
        "auth.User",
        on_delete=models.CASCADE,
        related_name="received_reviews",
    )
    reviewer_role = models.CharField(
        max_length=20,
        choices=ReviewerRole.choices,
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    feedback = models.TextField(max_length=1000, blank=True)
    communication = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    creativity = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    content_quality = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    reliability = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    professionalism = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    payment_experience = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    brief_clarity = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    moderation_status = models.CharField(
        max_length=20,
        choices=ModerationStatus.choices,
        default=ModerationStatus.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [
            models.Index(
                fields=("reviewee", "moderation_status", "-created_at"),
                name="review_profile_published_idx",
            ),
            models.Index(
                fields=("collaboration", "moderation_status"),
                name="review_collab_status_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("collaboration", "reviewer"),
                name="unique_reviewer_per_collaboration",
            ),
            models.CheckConstraint(
                condition=~models.Q(reviewer=models.F("reviewee")),
                name="reviewer_is_not_reviewee",
            ),
            models.CheckConstraint(
                condition=models.Q(rating__gte=1, rating__lte=5),
                name="review_rating_1_5",
            ),
            models.CheckConstraint(
                condition=models.Q(reviewer_role__in=("CREATOR", "ADVERTISER")),
                name="review_role_valid",
            ),
        ] + [
            models.CheckConstraint(
                condition=(
                    models.Q(**{f"{dimension}__isnull": True})
                    | models.Q(**{f"{dimension}__gte": 1, f"{dimension}__lte": 5})
                ),
                name=f"review_{dimension[:12]}_1_5",
            )
            for dimension in (
                "communication",
                "creativity",
                "content_quality",
                "reliability",
                "professionalism",
                "payment_experience",
                "brief_clarity",
            )
        ]
