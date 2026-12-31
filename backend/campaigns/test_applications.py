from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Barrier
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth.models import User
from django.db import IntegrityError, close_old_connections, connection, transaction
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from collaborations.models import CollaborationRequest, PortfolioItem
from notifications.models import ApplicationNotification

from .application_services import (
    CampaignCapacityReached,
    accept_application,
    active_commitment_count,
    ensure_capacity,
    submit_application,
)
from .models import Campaign, CampaignApplication


class CampaignApplicationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.advertiser = self.make_user("brand@example.com", UserProfile.Role.ADVERTISER)
        self.other_advertiser = self.make_user(
            "other-brand@example.com",
            UserProfile.Role.ADVERTISER,
        )
        self.creator = self.make_user("creator@example.com", UserProfile.Role.CREATOR)
        self.other_creator = self.make_user(
            "other-creator@example.com",
            UserProfile.Role.CREATOR,
        )
        self.admin = self.make_user("admin@example.com", UserProfile.Role.ADMIN)
        self.campaign = self.make_campaign()

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="StrongPass123!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            visibility=UserProfile.Visibility.PUBLIC,
            creator_display_name="Creator" if role == UserProfile.Role.CREATOR else "",
        )
        if role == UserProfile.Role.ADVERTISER:
            AdvertiserProfile.objects.create(
                user=user,
                business_name="Brand",
                visibility=AdvertiserProfile.Visibility.PUBLIC,
            )
        return user

    def make_campaign(self, *, status=Campaign.Status.PUBLISHED, max_creators=None, end_delta=20):
        today = timezone.localdate()
        return Campaign.objects.create(
            advertiser=self.advertiser,
            title="Spring launch",
            description="A product launch.",
            objective="Build awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["Instagram"],
            budget="5000.00",
            start_date=today,
            end_date=today + timedelta(days=end_delta),
            status=status,
            max_creators=max_creators,
        )

    def submit(self, campaign=None, *, creator=None, payload=None):
        self.client.force_authenticate(creator or self.creator)
        return self.client.post(
            f"/api/campaigns/{(campaign or self.campaign).pk}/applications/",
            payload
            or {
                "proposal_message": "I can create an authentic launch video.",
                "proposed_compensation": "725.50",
            },
            format="json",
        )

    def test_creator_submission_records_history_and_two_notifications(self):
        response = self.submit()

        self.assertEqual(response.status_code, 201)
        application = CampaignApplication.objects.get(pk=response.data["id"])
        self.assertEqual(application.status, CampaignApplication.Status.PENDING)
        self.assertEqual(application.proposed_compensation, Decimal("725.50"))
        self.assertEqual(
            list(
                application.history.values_list(
                    "previous_status",
                    "new_status",
                    "actor_id",
                )
            ),
            [(None, CampaignApplication.Status.PENDING, self.creator.pk)],
        )
        notifications = ApplicationNotification.objects.filter(application=application)
        self.assertEqual(notifications.count(), 2)
        self.assertSetEqual(
            set(notifications.values_list("recipient_id", flat=True)),
            {self.creator.pk, self.advertiser.pk},
        )
        self.assertEqual(
            notifications.values("event_key").distinct().count(),
            2,
        )
        self.assertFalse(
            any(
                "authentic launch video" in notification.description
                for notification in notifications
            )
        )

    def test_anonymous_organization_and_admin_cannot_submit(self):
        self.client.force_authenticate(user=None)
        anonymous = self.client.post(
            f"/api/campaigns/{self.campaign.pk}/applications/",
            {"proposal_message": "A proposal"},
            format="json",
        )
        self.assertEqual(anonymous.status_code, 401)

        for user in (self.advertiser, self.admin):
            with self.subTest(role=user.profile.role):
                self.client.force_authenticate(user)
                response = self.client.post(
                    f"/api/campaigns/{self.campaign.pk}/applications/",
                    {"proposal_message": "A proposal"},
                    format="json",
                )
                self.assertEqual(response.status_code, 403)

    def test_unpublished_cancelled_and_expired_campaigns_reject_submissions(self):
        unpublished = self.make_campaign(status=Campaign.Status.DRAFT)
        cancelled = self.make_campaign(status=Campaign.Status.CANCELLED)
        expired = self.make_campaign(end_delta=-1)

        for campaign in (unpublished, cancelled, expired):
            with self.subTest(campaign=campaign.pk):
                response = self.submit(campaign)
                self.assertEqual(response.status_code, 409)

    def test_duplicate_application_is_rejected_and_database_constraint_is_enforced(self):
        first = self.submit()
        second = self.submit()

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)
        self.assertEqual(CampaignApplication.objects.count(), 1)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                CampaignApplication.objects.create(
                    campaign=self.campaign,
                    creator=self.creator,
                    proposal_message="Duplicate at database level.",
                )

    def test_invalid_proposal_and_compensation_are_rejected(self):
        blank = self.submit(payload={"proposal_message": "   "})
        negative = self.submit(
            payload={
                "proposal_message": "A proposal",
                "proposed_compensation": "-0.01",
            }
        )
        too_precise = self.submit(
            payload={
                "proposal_message": "A proposal",
                "proposed_compensation": "1.999",
            }
        )

        self.assertEqual(blank.status_code, 400)
        self.assertEqual(negative.status_code, 400)
        self.assertEqual(too_precise.status_code, 400)
        self.assertEqual(CampaignApplication.objects.count(), 0)

    def test_only_own_public_portfolio_items_can_be_referenced(self):
        own_item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Public example",
            category="Video",
            is_published=True,
        )
        private_item = PortfolioItem.objects.create(
            creator=self.creator,
            title="Private example",
            category="Video",
            is_published=True,
            is_private=True,
        )
        other_item = PortfolioItem.objects.create(
            creator=self.other_creator,
            title="Another creator's work",
            category="Video",
            is_published=True,
        )

        response = self.submit(
            payload={
                "proposal_message": "Please review this public example.",
                "portfolio_item_ids": [own_item.pk],
            }
        )
        self.assertEqual(response.status_code, 201, response.data)
        application = CampaignApplication.objects.get(pk=response.data["id"])
        self.assertEqual(
            list(application.portfolio_items.values_list("pk", flat=True)),
            [own_item.pk],
        )

        for item in (private_item, other_item):
            with self.subTest(item=item.pk):
                other_response = self.submit(
                    campaign=self.make_campaign(),
                    creator=self.creator,
                    payload={
                        "proposal_message": "A proposal.",
                        "portfolio_item_ids": [item.pk],
                    },
                )
                self.assertEqual(other_response.status_code, 400)

    def test_creator_listing_and_detail_are_scoped_to_creator(self):
        application = self.create_application(self.campaign, self.creator)
        other_application = self.create_application(
            self.make_campaign(),
            self.other_creator,
        )
        self.client.force_authenticate(self.creator)

        listing = self.client.get("/api/campaigns/my-applications/")
        own_detail = self.client.get(
            f"/api/campaigns/my-applications/{application.pk}/"
        )
        other_detail = self.client.get(
            f"/api/campaigns/my-applications/{other_application.pk}/"
        )

        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(own_detail.status_code, 200)
        self.assertEqual(other_detail.status_code, 404)

    def test_creator_can_withdraw_pending_application_and_keeps_history(self):
        application = self.create_application(self.campaign, self.creator)
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/campaigns/my-applications/{application.pk}/withdraw/"
        )

        self.assertEqual(response.status_code, 200)
        application.refresh_from_db()
        self.assertEqual(application.status, CampaignApplication.Status.WITHDRAWN)
        self.assertIsNotNone(application.withdrawn_at)
        self.assertEqual(application.history.count(), 2)
        self.assertEqual(
            ApplicationNotification.objects.filter(
                application=application,
                event_type=ApplicationNotification.EventType.WITHDRAWN,
            ).count(),
            2,
        )

    def test_non_owner_and_organization_cannot_withdraw(self):
        application = self.create_application(self.campaign, self.creator)
        self.client.force_authenticate(self.other_creator)
        other_creator_response = self.client.post(
            f"/api/campaigns/my-applications/{application.pk}/withdraw/"
        )
        self.client.force_authenticate(self.advertiser)
        organization_response = self.client.post(
            f"/api/campaigns/my-applications/{application.pk}/withdraw/"
        )

        self.assertEqual(other_creator_response.status_code, 404)
        self.assertEqual(organization_response.status_code, 403)

    def test_withdrawal_is_terminal(self):
        application = self.create_application(self.campaign, self.creator)
        application.status = CampaignApplication.Status.REJECTED
        application.save(update_fields=("status",))
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/campaigns/my-applications/{application.pk}/withdraw/"
        )

        self.assertEqual(response.status_code, 409)

    def test_managed_application_listing_is_owner_scoped(self):
        application = self.create_application(self.campaign, self.creator)
        self.client.force_authenticate(self.advertiser)
        own_list = self.client.get("/api/campaigns/managed-applications/")
        self.assertEqual(own_list.status_code, 200)
        self.assertEqual(own_list.data["count"], 1)

        self.client.force_authenticate(self.other_advertiser)
        other_list = self.client.get("/api/campaigns/managed-applications/")
        other_detail = self.client.get(
            f"/api/campaigns/managed-applications/{application.pk}/"
        )
        self.assertEqual(other_list.data["count"], 0)
        self.assertEqual(other_detail.status_code, 404)

        self.client.force_authenticate(self.creator)
        creator_list = self.client.get("/api/campaigns/managed-applications/")
        self.assertEqual(creator_list.status_code, 403)

    def test_owner_acceptance_creates_one_collaboration_and_transfers_compensation(self):
        application = self.create_application(
            self.campaign,
            self.creator,
            compensation="725.50",
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/campaigns/managed-applications/{application.pk}/accept/"
        )

        self.assertEqual(response.status_code, 200)
        application.refresh_from_db()
        collaboration = application.resulting_collaboration
        self.assertEqual(application.status, CampaignApplication.Status.ACCEPTED)
        self.assertEqual(collaboration.status, CollaborationRequest.Status.ACCEPTED)
        self.assertEqual(collaboration.budget, application.proposed_compensation)
        self.assertEqual(collaboration.proposed_deliverables, self.campaign.deliverable_requirements or self.campaign.objective)
        self.assertEqual(
            CollaborationRequest.objects.filter(
                campaign=self.campaign,
                creator=self.creator,
            ).count(),
            1,
        )
        self.assertEqual(application.history.count(), 2)
        self.assertEqual(
            ApplicationNotification.objects.filter(
                application=application,
                event_type=ApplicationNotification.EventType.ACCEPTED,
            ).count(),
            2,
        )

    def test_acceptance_preserves_unspecified_compensation(self):
        application = self.create_application(
            self.campaign,
            self.creator,
            compensation=None,
        )
        accepted = accept_application(
            application_id=application.pk,
            advertiser=self.advertiser,
        )

        self.assertIsNone(accepted.resulting_collaboration.budget)

    def test_only_owner_can_accept_or_reject_and_rejection_is_audited(self):
        application = self.create_application(self.campaign, self.creator)
        self.client.force_authenticate(self.other_advertiser)
        non_owner_accept = self.client.post(
            f"/api/campaigns/managed-applications/{application.pk}/accept/"
        )
        self.client.force_authenticate(self.advertiser)
        reject = self.client.post(
            f"/api/campaigns/managed-applications/{application.pk}/reject/",
            {"reason": "The proposed content does not match the campaign brief."},
            format="json",
        )

        self.assertEqual(non_owner_accept.status_code, 404)
        self.assertEqual(reject.status_code, 200)
        application.refresh_from_db()
        self.assertEqual(application.status, CampaignApplication.Status.REJECTED)
        self.assertEqual(
            application.decision_reason,
            "The proposed content does not match the campaign brief.",
        )
        self.assertEqual(application.history.count(), 2)
        self.assertEqual(
            ApplicationNotification.objects.filter(
                application=application,
                event_type=ApplicationNotification.EventType.REJECTED,
            ).count(),
            2,
        )

    def test_decided_application_cannot_be_decided_again(self):
        application = self.create_application(self.campaign, self.creator)
        accept_application(application_id=application.pk, advertiser=self.advertiser)
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/campaigns/managed-applications/{application.pk}/reject/",
            {"reason": ""},
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(application.notifications.count(), 4)

    def test_active_direct_invitation_reserves_capacity_and_blocks_application_acceptance(self):
        campaign = self.make_campaign(max_creators=1)
        direct_invitation = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=campaign,
            proposed_deliverables="Direct invitation.",
            status=CollaborationRequest.Status.PENDING,
        )
        application = self.create_application(campaign, self.creator)

        self.assertEqual(active_commitment_count(campaign), 1)
        with self.assertRaises(CampaignCapacityReached):
            accept_application(
                application_id=application.pk,
                advertiser=self.advertiser,
            )
        application.refresh_from_db()
        self.assertEqual(application.status, CampaignApplication.Status.PENDING)
        self.assertIsNone(application.resulting_collaboration_id)
        self.assertTrue(
            CollaborationRequest.objects.filter(pk=direct_invitation.pk).exists()
        )

    def test_direct_invitation_creation_respects_capacity(self):
        campaign = self.make_campaign(max_creators=1)
        CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=campaign,
            proposed_deliverables="Existing pending invitation.",
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            "/api/collaborations/requests/",
            {
                "campaign_id": campaign.pk,
                "creator_id": self.creator.pk,
                "proposed_deliverables": "Another invitation.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            CollaborationRequest.objects.filter(campaign=campaign).count(),
            1,
        )

    def test_capacity_is_unlimited_when_unset_and_terminal_collaborations_release_slots(self):
        unlimited = self.make_campaign(max_creators=None)
        ensure_capacity(unlimited)

        limited = self.make_campaign(max_creators=1)
        terminal = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=limited,
            proposed_deliverables="Finished work.",
            status=CollaborationRequest.Status.COMPLETED,
        )
        self.assertEqual(active_commitment_count(limited), 0)
        ensure_capacity(limited)
        terminal.status = CollaborationRequest.Status.REJECTED
        terminal.save(update_fields=("status",))
        self.assertEqual(active_commitment_count(limited), 0)

    def test_accepted_application_and_linked_collaboration_count_once(self):
        campaign = self.make_campaign(max_creators=2)
        application = self.create_application(campaign, self.creator)
        accepted = accept_application(
            application_id=application.pk,
            advertiser=self.advertiser,
        )

        self.assertEqual(active_commitment_count(campaign), 1)
        self.assertEqual(
            CampaignApplication.objects.filter(
                pk=accepted.pk,
                resulting_collaboration__isnull=False,
            ).count(),
            1,
        )

    def test_capacity_cannot_be_reduced_below_active_commitments(self):
        campaign = self.make_campaign(max_creators=2)
        CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=campaign,
            proposed_deliverables="Existing commitment.",
        )
        CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=campaign,
            proposed_deliverables="Another existing commitment.",
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.patch(
            f"/api/campaigns/{campaign.pk}/",
            {"max_creators": 0},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.patch(
            f"/api/campaigns/{campaign.pk}/",
            {"max_creators": 1},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_collaboration_creation_failure_rolls_back_acceptance(self):
        application = self.create_application(self.campaign, self.creator)
        with patch(
            "campaigns.application_services.CollaborationRequest.objects.create",
            side_effect=RuntimeError("simulated collaboration failure"),
        ):
            with self.assertRaises(RuntimeError):
                accept_application(
                    application_id=application.pk,
                    advertiser=self.advertiser,
                )

        application.refresh_from_db()
        self.assertEqual(application.status, CampaignApplication.Status.PENDING)
        self.assertIsNone(application.resulting_collaboration_id)
        self.assertEqual(application.history.count(), 1)
        self.assertFalse(
            CollaborationRequest.objects.filter(
                campaign=self.campaign,
                creator=self.creator,
            ).exists()
        )
        self.assertEqual(
            ApplicationNotification.objects.filter(application=application).count(),
            2,
        )

    def test_notification_failure_rolls_back_application_decision(self):
        application = self.create_application(self.campaign, self.creator)
        with patch(
            "campaigns.application_services._create_notifications",
            side_effect=RuntimeError("simulated notification failure"),
        ):
            with self.assertRaises(RuntimeError):
                accept_application(
                    application_id=application.pk,
                    advertiser=self.advertiser,
                )

        application.refresh_from_db()
        self.assertEqual(application.status, CampaignApplication.Status.PENDING)
        self.assertIsNone(application.resulting_collaboration_id)
        self.assertEqual(application.history.count(), 1)
        self.assertEqual(
            ApplicationNotification.objects.filter(application=application).count(),
            2,
        )

    def create_application(self, campaign, creator, compensation="250.00"):
        return submit_application(
            campaign_id=campaign.pk,
            creator=creator,
            proposal_message="A well-considered campaign proposal.",
            compensation=compensation,
            portfolio_items=[],
        )

    def test_summary_tracks_pending_applications_and_creator_sees_updated_status(self):
        submit_response = self.submit()
        self.assertEqual(submit_response.status_code, 201)
        application_id = submit_response.data["id"]

        self.client.force_authenticate(self.advertiser)
        summary_response = self.client.get("/api/campaigns/summary/")
        self.assertEqual(summary_response.status_code, 200)
        self.assertEqual(summary_response.data["pending_applications"], 1)

        self.client.force_authenticate(self.other_advertiser)
        other_summary = self.client.get("/api/campaigns/summary/")
        self.assertEqual(other_summary.status_code, 200)
        self.assertEqual(other_summary.data["pending_applications"], 0)
        other_managed = self.client.get("/api/campaigns/managed-applications/")
        self.assertEqual(other_managed.status_code, 200)
        self.assertEqual(len(other_managed.data["results"]), 0)

        self.client.force_authenticate(None)
        unauth_managed = self.client.get("/api/campaigns/managed-applications/")
        self.assertEqual(unauth_managed.status_code, 401)

        self.client.force_authenticate(self.advertiser)
        accept_response = self.client.post(
            f"/api/campaigns/managed-applications/{application_id}/accept/"
        )
        self.assertEqual(accept_response.status_code, 200)
        self.assertEqual(accept_response.data["status"], "ACCEPTED")

        after_summary = self.client.get("/api/campaigns/summary/")
        self.assertEqual(after_summary.status_code, 200)
        self.assertEqual(after_summary.data["pending_applications"], 0)

        self.client.force_authenticate(self.creator)
        my_apps = self.client.get("/api/campaigns/my-applications/")
        self.assertEqual(my_apps.status_code, 200)
        self.assertEqual(my_apps.data["results"][0]["status"], "ACCEPTED")


@skipUnless(connection.vendor == "postgresql", "PostgreSQL locking is required.")
class CampaignApplicationConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.advertiser = self.make_user(
            "concurrent-brand@example.com",
            UserProfile.Role.ADVERTISER,
        )
        self.creator = self.make_user(
            "concurrent-creator@example.com",
            UserProfile.Role.CREATOR,
        )
        self.other_creator = self.make_user(
            "concurrent-other@example.com",
            UserProfile.Role.CREATOR,
        )
        today = timezone.localdate()
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Concurrent campaign",
            description="Concurrency coverage.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["Instagram"],
            budget="1000.00",
            start_date=today,
            end_date=today + timedelta(days=30),
            status=Campaign.Status.PUBLISHED,
            max_creators=1,
        )

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="StrongPass123!",
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def test_concurrent_duplicate_submissions_create_one_application(self):
        barrier = Barrier(2)

        def submit():
            close_old_connections()
            try:
                creator = User.objects.get(pk=self.creator.pk)
                barrier.wait(timeout=10)
                try:
                    submit_application(
                        campaign_id=self.campaign.pk,
                        creator=creator,
                        proposal_message="Concurrent proposal.",
                        compensation=None,
                        portfolio_items=[],
                    )
                    return "created"
                except ValidationError:
                    return "duplicate"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda _: submit(), range(2)))

        self.assertCountEqual(results, ["created", "duplicate"])
        self.assertEqual(
            CampaignApplication.objects.filter(
                campaign=self.campaign,
                creator=self.creator,
            ).count(),
            1,
        )

    def test_concurrent_acceptance_cannot_exceed_campaign_capacity(self):
        applications = [
            CampaignApplication.objects.create(
                campaign=self.campaign,
                creator=creator,
                proposal_message="Concurrent proposal.",
            )
            for creator in (self.creator, self.other_creator)
        ]
        barrier = Barrier(2)

        def accept(application_id):
            close_old_connections()
            try:
                advertiser = User.objects.get(pk=self.advertiser.pk)
                barrier.wait(timeout=10)
                try:
                    accept_application(
                        application_id=application_id,
                        advertiser=advertiser,
                    )
                    return "accepted"
                except CampaignCapacityReached:
                    return "capacity"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(
                executor.map(
                    accept,
                    [application.pk for application in applications],
                )
            )

        self.assertCountEqual(results, ["accepted", "capacity"])
        self.assertEqual(
            CollaborationRequest.objects.filter(
                campaign=self.campaign,
                status__in=(
                    CollaborationRequest.Status.PENDING,
                    CollaborationRequest.Status.ACCEPTED,
                    CollaborationRequest.Status.IN_PROGRESS,
                    CollaborationRequest.Status.SUBMITTED,
                    CollaborationRequest.Status.REVISION_REQUESTED,
                ),
            ).count(),
            1,
        )
