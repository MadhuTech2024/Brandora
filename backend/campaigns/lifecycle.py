from .models import Campaign


CAMPAIGN_TRANSITIONS = {
    Campaign.Status.DRAFT: {Campaign.Status.PUBLISHED},
    Campaign.Status.PUBLISHED: {Campaign.Status.IN_PROGRESS},
    Campaign.Status.IN_PROGRESS: {Campaign.Status.COMPLETED},
    Campaign.Status.COMPLETED: set(),
    Campaign.Status.CANCELLED: set(),
}

CANCELLABLE_CAMPAIGN_STATUSES = {
    Campaign.Status.DRAFT,
    Campaign.Status.PUBLISHED,
    Campaign.Status.IN_PROGRESS,
}

CREATABLE_CAMPAIGN_STATUSES = {
    Campaign.Status.DRAFT,
    Campaign.Status.PUBLISHED,
}
