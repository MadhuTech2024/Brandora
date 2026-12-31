from django.contrib.auth.models import User
from django.db import models


class Connection(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"

    requester = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="sent_connections",
    )
    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="received_connections",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(requester=models.F("recipient")),
                name="connections_no_self_request",
            ),
            models.UniqueConstraint(
                fields=("requester", "recipient"),
                condition=models.Q(status="PENDING"),
                name="connections_unique_pending_direction",
            ),
            models.UniqueConstraint(
                fields=("requester", "recipient"),
                condition=models.Q(status="ACCEPTED"),
                name="connections_unique_accepted_direction",
            ),
        ]
