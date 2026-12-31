from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError

from collaborations.models import CollaborationRequest
from notifications.models import ApplicationNotification
from notifications.services import create_notification

from .models import Campaign, CampaignApplication, CampaignApplicationHistory


ACTIVE_COMMITMENT_STATUSES = (
    CollaborationRequest.Status.PENDING,
    CollaborationRequest.Status.ACCEPTED,
    CollaborationRequest.Status.IN_PROGRESS,
    CollaborationRequest.Status.SUBMITTED,
    CollaborationRequest.Status.REVISION_REQUESTED,
)


class CampaignCapacityReached(APIException):
    status_code = 409
    default_detail = "This campaign has no remaining creator capacity."
    default_code = "campaign_capacity_reached"


class ApplicationConflict(APIException):
    status_code = 409
    default_detail = "This application can no longer be changed."
    default_code = "application_conflict"


def active_commitment_count(campaign):
    return CollaborationRequest.objects.filter(
        campaign_id=campaign.pk,
        status__in=ACTIVE_COMMITMENT_STATUSES,
    ).count()


def ensure_capacity(campaign, additional=1):
    if campaign.max_creators is None:
        return
    if active_commitment_count(campaign) + additional > campaign.max_creators:
        raise CampaignCapacityReached()


def _ensure_campaign_open(campaign):
    if campaign.status != Campaign.Status.PUBLISHED:
        raise ApplicationConflict("This campaign is not open for applications.")
    if campaign.end_date < timezone.localdate():
        raise ApplicationConflict("The campaign application deadline has passed.")


def _record_history(application, previous_status, new_status, actor, reason=""):
    CampaignApplicationHistory.objects.create(
        application=application,
        previous_status=previous_status,
        new_status=new_status,
        actor=actor,
        reason=reason,
    )


def _create_notifications(application, actor, event_type):
    campaign_title = application.campaign.title
    event_content = {
        ApplicationNotification.EventType.SUBMITTED: (
            "Application submitted",
            f"An application was submitted for {campaign_title}.",
        ),
        ApplicationNotification.EventType.ACCEPTED: (
            "Application accepted",
            f"The application for {campaign_title} was accepted.",
        ),
        ApplicationNotification.EventType.REJECTED: (
            "Application rejected",
            f"The application for {campaign_title} was rejected.",
        ),
        ApplicationNotification.EventType.WITHDRAWN: (
            "Application withdrawn",
            f"The application for {campaign_title} was withdrawn.",
        ),
    }
    title, description = event_content[event_type]
    recipients = {application.creator_id, application.campaign.advertiser_id}
    for recipient_id in recipients:
        create_notification(
            recipient_id=recipient_id,
            actor=actor,
            event_type=event_type,
            event_key=(
                f"campaign-application:{application.pk}:{event_type}:{recipient_id}"
            ),
            title=title,
            description=description,
            related_entity_type=ApplicationNotification.RelatedEntityType.APPLICATION,
            related_entity_id=application.pk,
            application=application,
        )


@transaction.atomic
def submit_application(*, campaign_id, creator, proposal_message, compensation, portfolio_items):
    try:
        with transaction.atomic():
            campaign = Campaign.objects.select_for_update().get(pk=campaign_id)
            _ensure_campaign_open(campaign)
            application = CampaignApplication.objects.create(
                campaign=campaign,
                creator=creator,
                proposal_message=proposal_message,
                proposed_compensation=compensation,
            )
            if portfolio_items:
                application.portfolio_items.set(portfolio_items)
            _record_history(
                application,
                previous_status=None,
                new_status=CampaignApplication.Status.PENDING,
                actor=creator,
            )
            _create_notifications(
                application,
                creator,
                ApplicationNotification.EventType.SUBMITTED,
            )
            return application
    except IntegrityError as exc:
        if CampaignApplication.objects.filter(
            campaign_id=campaign_id,
            creator=creator,
        ).exists():
            raise ValidationError(
                {"detail": "You have already applied to this campaign."}
            ) from exc
        raise


@transaction.atomic
def withdraw_application(*, application_id, creator):
    application = CampaignApplication.objects.select_for_update().select_related(
        "campaign"
    ).get(pk=application_id, creator=creator)
    if application.status != CampaignApplication.Status.PENDING:
        raise ApplicationConflict("Only pending applications can be withdrawn.")

    now = timezone.now()
    application.status = CampaignApplication.Status.WITHDRAWN
    application.withdrawn_at = now
    application.updated_at = now
    application.save(update_fields=("status", "withdrawn_at", "updated_at"))
    _record_history(
        application,
        previous_status=CampaignApplication.Status.PENDING,
        new_status=CampaignApplication.Status.WITHDRAWN,
        actor=creator,
    )
    _create_notifications(
        application,
        creator,
        ApplicationNotification.EventType.WITHDRAWN,
    )
    return application


def _lock_owned_application(*, application_id, advertiser):
    application_ref = CampaignApplication.objects.filter(
        pk=application_id,
        campaign__advertiser=advertiser,
    ).values("campaign_id").first()
    if application_ref is None:
        from django.http import Http404

        raise Http404
    campaign = Campaign.objects.select_for_update().get(
        pk=application_ref["campaign_id"],
        advertiser=advertiser,
    )
    application = CampaignApplication.objects.select_for_update().select_related(
        "campaign",
        "creator",
    ).get(pk=application_id, campaign=campaign)
    return campaign, application


@transaction.atomic
def accept_application(*, application_id, advertiser):
    campaign, application = _lock_owned_application(
        application_id=application_id,
        advertiser=advertiser,
    )
    if application.status != CampaignApplication.Status.PENDING:
        raise ApplicationConflict("Only pending applications can be accepted.")
    _ensure_campaign_open(campaign)
    ensure_capacity(campaign)

    existing_active = CollaborationRequest.objects.filter(
        campaign=campaign,
        creator=application.creator,
        status__in=ACTIVE_COMMITMENT_STATUSES,
    ).exists()
    if existing_active:
        raise ApplicationConflict(
            "An active collaboration already exists for this creator and campaign."
        )

    now = timezone.now()
    try:
        with transaction.atomic():
            collaboration = CollaborationRequest.objects.create(
                advertiser=advertiser,
                creator=application.creator,
                campaign=campaign,
                proposed_deliverables=(
                    campaign.deliverable_requirements
                    or campaign.objective
                    or campaign.title
                ),
                message=application.proposal_message,
                budget=application.proposed_compensation,
                status=CollaborationRequest.Status.ACCEPTED,
                responded_at=now,
            )
            application.resulting_collaboration = collaboration
            application.status = CampaignApplication.Status.ACCEPTED
            application.decided_at = now
            application.decision_reason = ""
            application.updated_at = now
            application.save(
                update_fields=(
                    "resulting_collaboration",
                    "status",
                    "decided_at",
                    "decision_reason",
                    "updated_at",
                )
            )
            _record_history(
                application,
                previous_status=CampaignApplication.Status.PENDING,
                new_status=CampaignApplication.Status.ACCEPTED,
                actor=advertiser,
            )
            _create_notifications(
                application,
                advertiser,
                ApplicationNotification.EventType.ACCEPTED,
            )
            if collaboration.budget is not None:
                from payments.services import ensure_agreement
                ensure_agreement(
                    collaboration,
                    source="APPLICATION",
                )
    except IntegrityError as exc:
        database_error = exc.__cause__
        constraint_name = getattr(
            getattr(database_error, "diag", None),
            "constraint_name",
            None,
        )
        sqlite_duplicate = (
            "UNIQUE constraint failed: "
            "collaborations_collaborationrequest.creator_id, "
            "collaborations_collaborationrequest.campaign_id"
        )
        if (
            constraint_name == "uniq_active_creator_campaign"
            or sqlite_duplicate in str(database_error)
        ):
            raise ApplicationConflict(
                "An active collaboration already exists for this creator and campaign."
            ) from exc
        raise
    return application


@transaction.atomic
def reject_application(*, application_id, advertiser, reason=""):
    campaign, application = _lock_owned_application(
        application_id=application_id,
        advertiser=advertiser,
    )
    if application.status != CampaignApplication.Status.PENDING:
        raise ApplicationConflict("Only pending applications can be rejected.")

    now = timezone.now()
    application.status = CampaignApplication.Status.REJECTED
    application.decision_reason = reason
    application.decided_at = now
    application.updated_at = now
    application.save(
        update_fields=("status", "decision_reason", "decided_at", "updated_at")
    )
    _record_history(
        application,
        previous_status=CampaignApplication.Status.PENDING,
        new_status=CampaignApplication.Status.REJECTED,
        actor=advertiser,
        reason=reason,
    )
    _create_notifications(
        application,
        advertiser,
        ApplicationNotification.EventType.REJECTED,
    )
    return application
