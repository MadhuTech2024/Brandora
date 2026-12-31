"""Collaboration and deliverable state transition policy.

Collaboration:
PENDING -> ACCEPTED | REJECTED
ACCEPTED -> IN_PROGRESS | SUBMITTED | REVISION_REQUESTED | REJECTED | COMPLETED
IN_PROGRESS -> SUBMITTED | REVISION_REQUESTED | REJECTED | COMPLETED
SUBMITTED -> IN_PROGRESS | REVISION_REQUESTED | REJECTED | COMPLETED
REVISION_REQUESTED -> IN_PROGRESS | SUBMITTED | REJECTED | COMPLETED
Any rejected deliverable moves the collaboration to REJECTED. This existing
status also represents a creator-declined invitation; the model does not retain
the rejection reason. REJECTED and COMPLETED are terminal.

Deliverable:
DRAFT -> SUBMITTED -> APPROVED | REVISION_REQUESTED | REJECTED
REVISION_REQUESTED -> RESUBMITTED -> APPROVED | REVISION_REQUESTED | REJECTED
APPROVED and REJECTED are terminal. A collaboration completes only after all
its deliverables have been approved.
"""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import CollaborationRequest, Deliverable


COLLABORATION_TRANSITIONS = {
    CollaborationRequest.Status.PENDING: {
        CollaborationRequest.Status.ACCEPTED,
        CollaborationRequest.Status.REJECTED,
    },
    CollaborationRequest.Status.ACCEPTED: {
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REVISION_REQUESTED,
        CollaborationRequest.Status.REJECTED,
        CollaborationRequest.Status.COMPLETED,
    },
    CollaborationRequest.Status.IN_PROGRESS: {
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REVISION_REQUESTED,
        CollaborationRequest.Status.REJECTED,
        CollaborationRequest.Status.COMPLETED,
    },
    CollaborationRequest.Status.SUBMITTED: {
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.REVISION_REQUESTED,
        CollaborationRequest.Status.REJECTED,
        CollaborationRequest.Status.COMPLETED,
    },
    CollaborationRequest.Status.REVISION_REQUESTED: {
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REJECTED,
        CollaborationRequest.Status.COMPLETED,
    },
    CollaborationRequest.Status.REJECTED: set(),
    CollaborationRequest.Status.COMPLETED: set(),
}

DELIVERABLE_TRANSITIONS = {
    Deliverable.Status.DRAFT: {Deliverable.Status.SUBMITTED},
    Deliverable.Status.SUBMITTED: {
        Deliverable.Status.APPROVED,
        Deliverable.Status.REVISION_REQUESTED,
        Deliverable.Status.REJECTED,
    },
    Deliverable.Status.REVISION_REQUESTED: {Deliverable.Status.RESUBMITTED},
    Deliverable.Status.RESUBMITTED: {
        Deliverable.Status.APPROVED,
        Deliverable.Status.REVISION_REQUESTED,
        Deliverable.Status.REJECTED,
    },
    Deliverable.Status.APPROVED: set(),
    Deliverable.Status.REJECTED: set(),
}


@transaction.atomic
def sync_collaboration_status(collaboration):
    collaboration = CollaborationRequest.objects.select_for_update().get(
        pk=collaboration.pk
    )
    if collaboration.status in {
        CollaborationRequest.Status.REJECTED,
        CollaborationRequest.Status.COMPLETED,
    }:
        return

    deliverable_statuses = list(
        collaboration.deliverables.values_list("status", flat=True)
    )
    if not deliverable_statuses:
        return

    if Deliverable.Status.REJECTED in deliverable_statuses:
        next_status = CollaborationRequest.Status.REJECTED
    elif all(
        item_status == Deliverable.Status.APPROVED
        for item_status in deliverable_statuses
    ):
        next_status = CollaborationRequest.Status.COMPLETED
    elif Deliverable.Status.REVISION_REQUESTED in deliverable_statuses:
        next_status = CollaborationRequest.Status.REVISION_REQUESTED
    elif any(
        item_status in {
            Deliverable.Status.SUBMITTED,
            Deliverable.Status.RESUBMITTED,
        }
        for item_status in deliverable_statuses
    ):
        next_status = CollaborationRequest.Status.SUBMITTED
    elif Deliverable.Status.APPROVED in deliverable_statuses:
        next_status = CollaborationRequest.Status.IN_PROGRESS
    elif collaboration.status == CollaborationRequest.Status.ACCEPTED:
        next_status = CollaborationRequest.Status.ACCEPTED
    else:
        next_status = CollaborationRequest.Status.IN_PROGRESS

    if next_status == collaboration.status:
        return
    if next_status not in COLLABORATION_TRANSITIONS[collaboration.status]:
        raise ValidationError(
            {"status": "This collaboration cannot make that state transition."}
        )

    collaboration.status = next_status
    collaboration.save(update_fields=("status", "updated_at"))
