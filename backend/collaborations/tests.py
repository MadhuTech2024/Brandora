from datetime import timedelta

from django.contrib.auth.models import User
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.models import UserProfile
from campaigns.models import Campaign
from .lifecycle import sync_collaboration_status
from .models import CollaborationRequest, Deliverable, PortfolioItem, SavedCreator


class CreatorWorkspaceApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.advertiser = self._user("advertiser@example.com", UserProfile.Role.ADVERTISER)
        self.creator = self._user("creator@example.com", UserProfile.Role.CREATOR)
        self.other_creator = self._user(
            "other-creator@example.com",
            UserProfile.Role.CREATOR,
        )
        self.admin = self._user("admin@example.com", UserProfile.Role.ADMIN)
        self.creator.profile.creator_display_name = "Creator One"
        self.creator.profile.save()
        today = timezone.localdate()
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Launch",
            description="A launch campaign.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=4000,
            start_date=today,
            end_date=today + timedelta(days=30),
        )
        self.request = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="One review.",
            budget=900,
        )
        self.deliverable = Deliverable.objects.create(
            collaboration=self.request,
            title="Review",
            deliverable_type="Video",
            content_url="https://example.com/current",
        )

    def _user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="StrongPass123!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            visibility=(
                UserProfile.Visibility.PUBLIC
                if role == UserProfile.Role.CREATOR
                else UserProfile.Visibility.PRIVATE
            ),
        )
        return user

    def test_creator_only_sees_own_invitations(self):
        CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=self.campaign,
            proposed_deliverables="Other creator work.",
        )
        self.client.force_authenticate(self.creator)

        response = self.client.get("/api/collaborations/creator/requests/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["id"], self.request.id)

    def test_creator_active_collaboration_filter_excludes_pending_and_rejected(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        second_campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Second campaign",
            description="Another campaign.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=2000,
            start_date=self.campaign.start_date,
            end_date=self.campaign.end_date,
        )
        rejected_request = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=second_campaign,
            proposed_deliverables="A rejected review.",
        )
        rejected_request.status = CollaborationRequest.Status.REJECTED
        rejected_request.save()
        pending_campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Pending campaign",
            description="A pending campaign.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=self.campaign.start_date,
            end_date=self.campaign.end_date,
        )
        pending_request = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=pending_campaign,
            proposed_deliverables="A pending review.",
        )
        completed_campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Completed campaign",
            description="A completed campaign.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1500,
            start_date=self.campaign.start_date,
            end_date=self.campaign.end_date,
        )
        completed_request = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=completed_campaign,
            proposed_deliverables="Completed work.",
            status=CollaborationRequest.Status.COMPLETED,
        )
        self.client.force_authenticate(self.creator)

        response = self.client.get(
            "/api/collaborations/creator/requests/?active=true"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [self.request.id],
        )
        result_ids = [item["id"] for item in response.data["results"]]
        self.assertNotIn(rejected_request.id, result_ids)
        self.assertNotIn(pending_request.id, result_ids)
        self.assertNotIn(completed_request.id, result_ids)

    def test_saved_creator_collection_filters_visible_creator_ids(self):
        matching = SavedCreator.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
        )
        SavedCreator.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.get(
            f"/api/collaborations/saved-creators/?creator_ids={self.creator.id}"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [matching.id],
        )

        invalid_response = self.client.get(
            "/api/collaborations/saved-creators/?creator_ids=not-an-id"
        )
        self.assertEqual(invalid_response.status_code, 400)

    def test_creator_can_retrieve_own_invitation(self):
        self.client.force_authenticate(self.creator)

        response = self.client.get(
            f"/api/collaborations/creator/requests/{self.request.id}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], self.request.id)

    def test_deliverable_lists_filter_by_status(self):
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.save()
        second_deliverable = Deliverable.objects.create(
            collaboration=self.request,
            title="Draft",
            deliverable_type="Post",
        )

        self.client.force_authenticate(self.advertiser)
        advertiser_response = self.client.get(
            "/api/collaborations/deliverables/?status=SUBMITTED"
        )
        self.assertEqual(advertiser_response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in advertiser_response.data["results"]],
            [self.deliverable.id],
        )

        self.client.force_authenticate(self.creator)
        creator_response = self.client.get(
            "/api/collaborations/creator/deliverables/?status=DRAFT"
        )
        self.assertEqual(creator_response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in creator_response.data["results"]],
            [second_deliverable.id],
        )

    def test_creator_cannot_retrieve_another_creators_invitation(self):
        other_request = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=self.campaign,
            proposed_deliverables="Other creator work.",
        )
        self.client.force_authenticate(self.creator)

        response = self.client.get(
            f"/api/collaborations/creator/requests/{other_request.id}/"
        )

        self.assertEqual(response.status_code, 404)

    def test_creator_cannot_create_through_invitation_collection(self):
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            "/api/collaborations/creator/requests/",
            {"status": CollaborationRequest.Status.ACCEPTED},
            format="json",
        )

        self.assertEqual(response.status_code, 405)

    def test_creator_can_accept_pending_invitation(self):
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/collaborations/creator/requests/{self.request.id}/respond/",
            {"decision": "ACCEPTED"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.ACCEPTED)
        self.assertIsNotNone(self.request.responded_at)

    def test_creator_can_reject_pending_invitation(self):
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/collaborations/creator/requests/{self.request.id}/respond/",
            {"decision": CollaborationRequest.Status.REJECTED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.REJECTED)
        self.assertIsNotNone(self.request.responded_at)

    def test_creator_cannot_answer_finalized_invitation(self):
        self.request.status = CollaborationRequest.Status.REJECTED
        self.request.save()
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/collaborations/creator/requests/{self.request.id}/respond/",
            {"decision": "ACCEPTED"},
            format="json",
        )

        self.assertEqual(response.status_code, 409)

    def test_creator_can_submit_and_resubmit_deliverable(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.client.force_authenticate(self.creator)
        submit_response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {
                "content_url": "https://example.com/submission",
                "notes": "Initial submission.",
            },
            format="json",
        )
        self.assertEqual(submit_response.status_code, 200)
        self.assertEqual(submit_response.data["status"], "SUBMITTED")
        initial_submission_at = submit_response.data["submitted_at"]

        self.client.force_authenticate(self.advertiser)
        review_response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.REVISION_REQUESTED,
                "review_notes": "Improve the opening.",
            },
            format="json",
        )
        self.assertEqual(review_response.status_code, 200)

        self.client.force_authenticate(self.creator)
        resubmit_response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {
                "content_url": "https://example.com/revised",
                "notes": "Revised opening.",
            },
            format="json",
        )
        self.assertEqual(resubmit_response.status_code, 200)
        self.assertEqual(resubmit_response.data["status"], "RESUBMITTED")
        self.assertIsNotNone(resubmit_response.data["resubmitted_at"])
        self.assertEqual(resubmit_response.data["submitted_at"], initial_submission_at)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.SUBMITTED)

    def test_advertiser_can_review_resubmitted_deliverable(self):
        self.request.status = CollaborationRequest.Status.SUBMITTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.RESUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.resubmitted_at = timezone.now()
        self.deliverable.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.deliverable.refresh_from_db()
        self.request.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.APPROVED)
        self.assertEqual(self.request.status, CollaborationRequest.Status.COMPLETED)

    def test_creator_cannot_submit_invalid_url(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.client.force_authenticate(self.creator)

        response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {"content_url": "javascript:alert(1)"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.DRAFT)

    def test_advertiser_cannot_create_duplicate_active_request(self):
        self.client.force_authenticate(self.advertiser)
        response = self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": self.creator.id,
                "campaign_id": self.campaign.id,
                "proposed_deliverables": "Another review.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("active collaboration request", str(response.data))
        self.assertEqual(CollaborationRequest.objects.count(), 1)

    def test_new_request_is_allowed_after_terminal_request(self):
        self.request.status = CollaborationRequest.Status.REJECTED
        self.request.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": self.creator.id,
                "campaign_id": self.campaign.id,
                "proposed_deliverables": "A later review.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(CollaborationRequest.objects.count(), 2)

    def test_new_request_is_allowed_after_completed_request(self):
        self.request.status = CollaborationRequest.Status.COMPLETED
        self.request.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": self.creator.id,
                "campaign_id": self.campaign.id,
                "proposed_deliverables": "A later campaign.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(CollaborationRequest.objects.count(), 2)

    def test_cancelled_campaign_rejects_new_collaboration_requests(self):
        self.request.status = CollaborationRequest.Status.REJECTED
        self.request.save()
        self.campaign.status = Campaign.Status.CANCELLED
        self.campaign.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": self.creator.id,
                "campaign_id": self.campaign.id,
                "proposed_deliverables": "A later review.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(CollaborationRequest.objects.count(), 1)

    def test_pending_invitation_on_cancelled_campaign_cannot_be_accepted(self):
        self.campaign.status = Campaign.Status.CANCELLED
        self.campaign.save()
        self.client.force_authenticate(self.creator)

        response = self.client.post(
            f"/api/collaborations/creator/requests/{self.request.id}/respond/",
            {"decision": CollaborationRequest.Status.ACCEPTED},
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.PENDING)

    def test_active_collaboration_can_finish_after_campaign_cancellation(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.campaign.status = Campaign.Status.CANCELLED
        self.campaign.save()
        self.client.force_authenticate(self.creator)

        submission = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {"content_url": "https://example.com/submission"},
            format="json",
        )

        self.assertEqual(submission.status_code, 200)
        self.assertEqual(submission.data["status"], Deliverable.Status.SUBMITTED)
        self.client.force_authenticate(self.advertiser)
        review = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )

        self.assertEqual(review.status_code, 200)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.COMPLETED)

    def test_database_constraint_rejects_duplicate_active_request(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                CollaborationRequest.objects.create(
                    advertiser=self.advertiser,
                    creator=self.creator,
                    campaign=self.campaign,
                    proposed_deliverables="Duplicate request.",
                )
        self.assertEqual(CollaborationRequest.objects.count(), 1)

    def test_creator_cannot_submit_before_invitation_acceptance(self):
        self.client.force_authenticate(self.creator)
        for invitation_status in (
            CollaborationRequest.Status.PENDING,
            CollaborationRequest.Status.REJECTED,
        ):
            self.request.status = invitation_status
            self.request.save()
            before = (
                self.deliverable.content_url,
                self.deliverable.notes,
                self.deliverable.status,
                self.deliverable.submitted_at,
            )
            response = self.client.patch(
                f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
                {"content_url": "https://example.com/submission"},
                format="json",
            )

            self.assertEqual(response.status_code, 409)
            self.deliverable.refresh_from_db()
            self.assertEqual(
                (
                    self.deliverable.content_url,
                    self.deliverable.notes,
                    self.deliverable.status,
                    self.deliverable.submitted_at,
                ),
                before,
            )

    def test_creator_cannot_repeat_submission_without_revision_request(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.save()
        before = (
            self.deliverable.content_url,
            self.deliverable.notes,
            self.deliverable.status,
            self.deliverable.submitted_at,
        )
        self.client.force_authenticate(self.creator)

        response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {
                "content_url": "https://example.com/duplicate",
                "notes": "Unauthorized replacement.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.deliverable.refresh_from_db()
        self.assertEqual(
            (
                self.deliverable.content_url,
                self.deliverable.notes,
                self.deliverable.status,
                self.deliverable.submitted_at,
            ),
            before,
        )

    def test_creator_cannot_set_deliverable_status_in_submission(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.client.force_authenticate(self.creator)

        response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {
                "content_url": "https://example.com/submission",
                "status": Deliverable.Status.APPROVED,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.DRAFT)

    def test_advertiser_review_requires_submitted_deliverable(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        before = (
            self.deliverable.status,
            self.deliverable.review_notes,
            self.deliverable.reviewed_at,
        )
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.APPROVED,
                "review_notes": "Looks good.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.deliverable.refresh_from_db()
        self.assertEqual(
            (
                self.deliverable.status,
                self.deliverable.review_notes,
                self.deliverable.reviewed_at,
            ),
            before,
        )
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.ACCEPTED)

    def test_revision_requested_deliverable_can_be_resubmitted(self):
        self.request.status = CollaborationRequest.Status.REVISION_REQUESTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.REVISION_REQUESTED
        self.deliverable.review_notes = "Improve the opening."
        self.deliverable.save()
        self.client.force_authenticate(self.creator)

        response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {"content_url": "https://example.com/revised"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], Deliverable.Status.RESUBMITTED)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.SUBMITTED)

    def test_review_can_request_revision_from_submitted_deliverable(self):
        self.request.status = CollaborationRequest.Status.SUBMITTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.REVISION_REQUESTED,
                "review_notes": "Please revise the opening.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.deliverable.refresh_from_db()
        self.request.refresh_from_db()
        self.assertEqual(
            self.deliverable.status,
            Deliverable.Status.REVISION_REQUESTED,
        )
        self.assertEqual(
            self.request.status,
            CollaborationRequest.Status.REVISION_REQUESTED,
        )

    def test_rejected_deliverable_cannot_be_reviewed_or_resubmitted(self):
        self.request.status = CollaborationRequest.Status.SUBMITTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.save()
        self.client.force_authenticate(self.advertiser)

        reject_response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.REJECTED,
                "review_notes": "This work does not meet the brief.",
            },
            format="json",
        )

        self.assertEqual(reject_response.status_code, 200)
        self.deliverable.refresh_from_db()
        self.request.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.REJECTED)
        self.assertEqual(self.request.status, CollaborationRequest.Status.REJECTED)
        before = (
            self.deliverable.status,
            self.deliverable.content_url,
            self.deliverable.review_notes,
            self.deliverable.reviewed_at,
        )

        repeated_review = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.APPROVED,
                "review_notes": "Approve it now.",
            },
            format="json",
        )
        self.assertEqual(repeated_review.status_code, 409)

        self.client.force_authenticate(self.creator)
        resubmission = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {"content_url": "https://example.com/again"},
            format="json",
        )
        self.assertEqual(resubmission.status_code, 409)
        self.deliverable.refresh_from_db()
        self.assertEqual(
            (
                self.deliverable.status,
                self.deliverable.content_url,
                self.deliverable.review_notes,
                self.deliverable.reviewed_at,
            ),
            before,
        )

    def test_mixed_approved_and_rejected_deliverables_reject_collaboration(self):
        self.request.status = CollaborationRequest.Status.SUBMITTED
        self.request.save()
        second_deliverable = Deliverable.objects.create(
            collaboration=self.request,
            title="Short cut",
            deliverable_type="Video",
            content_url="https://example.com/second",
            status=Deliverable.Status.SUBMITTED,
            submitted_at=timezone.now(),
        )
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.save()
        self.client.force_authenticate(self.advertiser)

        approved_response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )
        self.assertEqual(approved_response.status_code, 200)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.SUBMITTED)

        rejected_response = self.client.post(
            f"/api/collaborations/deliverables/{second_deliverable.id}/review/",
            {
                "status": Deliverable.Status.REJECTED,
                "review_notes": "This deliverable does not meet the brief.",
            },
            format="json",
        )
        self.assertEqual(rejected_response.status_code, 200)

        self.deliverable.refresh_from_db()
        second_deliverable.refresh_from_db()
        self.request.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.APPROVED)
        self.assertEqual(second_deliverable.status, Deliverable.Status.REJECTED)
        self.assertEqual(self.request.status, CollaborationRequest.Status.REJECTED)
        self.assertNotEqual(
            self.request.status,
            CollaborationRequest.Status.COMPLETED,
        )

    def test_completed_collaboration_requires_all_deliverables_approved(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        second_deliverable = Deliverable.objects.create(
            collaboration=self.request,
            title="Short cut",
            deliverable_type="Video",
        )
        self.client.force_authenticate(self.creator)
        for deliverable in (self.deliverable, second_deliverable):
            response = self.client.patch(
                f"/api/collaborations/creator/deliverables/{deliverable.id}/",
                {"content_url": f"https://example.com/{deliverable.id}"},
                format="json",
            )
            self.assertEqual(response.status_code, 200)

        self.client.force_authenticate(self.advertiser)
        first_review = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )
        self.assertEqual(first_review.status_code, 200)
        self.request.refresh_from_db()
        self.assertNotEqual(
            self.request.status,
            CollaborationRequest.Status.COMPLETED,
        )

        second_review = self.client.post(
            f"/api/collaborations/deliverables/{second_deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )
        self.assertEqual(second_review.status_code, 200)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.COMPLETED)

    def test_sync_does_not_reopen_rejected_collaboration(self):
        self.request.status = CollaborationRequest.Status.REJECTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.APPROVED
        self.deliverable.save()

        sync_collaboration_status(self.request)

        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.REJECTED)

    def test_sync_does_not_overwrite_completed_collaboration(self):
        self.request.status = CollaborationRequest.Status.COMPLETED
        self.request.save()
        self.deliverable.status = Deliverable.Status.REVISION_REQUESTED
        self.deliverable.save()

        sync_collaboration_status(self.request)

        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.COMPLETED)

    def test_sync_does_not_overwrite_terminal_state_from_stale_instance(self):
        stale_request = CollaborationRequest.objects.get(pk=self.request.pk)
        self.request.status = CollaborationRequest.Status.REJECTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.APPROVED
        self.deliverable.save()

        sync_collaboration_status(stale_request)

        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.REJECTED)

    def test_sync_rejects_invalid_collaboration_transition(self):
        self.deliverable.status = Deliverable.Status.APPROVED
        self.deliverable.save()

        with self.assertRaises(ValidationError):
            sync_collaboration_status(self.request)

        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.PENDING)

    def test_creator_cannot_submit_another_creators_deliverable(self):
        before = (
            self.deliverable.content_url,
            self.deliverable.notes,
            self.deliverable.status,
        )
        self.client.force_authenticate(self.other_creator)

        response = self.client.patch(
            f"/api/collaborations/creator/deliverables/{self.deliverable.id}/",
            {"content_url": "https://example.com/submission"},
            format="json",
        )

        self.assertEqual(response.status_code, 404)
        self.deliverable.refresh_from_db()
        self.assertEqual(
            (
                self.deliverable.content_url,
                self.deliverable.notes,
                self.deliverable.status,
            ),
            before,
        )

    def test_creator_can_manage_own_portfolio(self):
        self.client.force_authenticate(self.creator)
        create_response = self.client.post(
            "/api/collaborations/creator/portfolio/",
            {
                "title": "Product review",
                "description": "A focused review.",
                "category": "Technology",
                "platform": "YouTube",
                "external_url": "https://example.com/portfolio",
                "image_url": "https://example.com/image",
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)
        item_id = create_response.data["id"]

        list_response = self.client.get("/api/collaborations/creator/portfolio/")
        self.assertEqual(list_response.data["results"][0]["id"], item_id)

        self.client.force_authenticate(self.other_creator)
        other_list = self.client.get("/api/collaborations/creator/portfolio/")
        self.assertEqual(other_list.data["results"], [])

    def test_advertiser_cannot_use_creator_endpoints(self):
        self.client.force_authenticate(self.advertiser)

        response = self.client.get("/api/collaborations/creator/requests/")

        self.assertEqual(response.status_code, 403)

    def test_advertiser_cannot_access_another_advertisers_collaboration(self):
        other_advertiser = self._user(
            "other-advertiser@example.com",
            UserProfile.Role.ADVERTISER,
        )
        other_campaign = Campaign.objects.create(
            advertiser=other_advertiser,
            title="Other campaign",
            description="A separate campaign.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=timezone.localdate(),
            end_date=timezone.localdate() + timedelta(days=7),
        )
        other_request = CollaborationRequest.objects.create(
            advertiser=other_advertiser,
            creator=self.other_creator,
            campaign=other_campaign,
            proposed_deliverables="Separate work.",
        )
        other_deliverable = Deliverable.objects.create(
            collaboration=other_request,
            title="Separate deliverable",
            deliverable_type="Video",
        )
        self.client.force_authenticate(self.advertiser)

        request_list = self.client.get("/api/collaborations/requests/")
        request_detail = self.client.get(
            f"/api/collaborations/requests/{other_request.id}/"
        )
        deliverable_list = self.client.get("/api/collaborations/deliverables/")
        deliverable_detail = self.client.get(
            f"/api/collaborations/deliverables/{other_deliverable.id}/"
        )
        foreign_campaign_request = self.client.post(
            "/api/collaborations/requests/",
            {
                "creator_id": self.other_creator.id,
                "campaign_id": other_campaign.id,
                "proposed_deliverables": "Unauthorized campaign.",
            },
            format="json",
        )

        self.assertEqual(request_list.status_code, 200)
        self.assertEqual(
            [item["id"] for item in request_list.data["results"]],
            [self.request.id],
        )
        self.assertEqual(request_detail.status_code, 404)
        self.assertEqual(deliverable_list.status_code, 200)
        self.assertEqual(
            [item["id"] for item in deliverable_list.data["results"]],
            [self.deliverable.id],
        )
        self.assertEqual(deliverable_detail.status_code, 404)
        self.assertEqual(foreign_campaign_request.status_code, 400)

    def test_advertiser_cannot_change_collaboration_through_generic_endpoint(self):
        self.client.force_authenticate(self.advertiser)

        patch_response = self.client.patch(
            f"/api/collaborations/requests/{self.request.id}/",
            {"status": CollaborationRequest.Status.REJECTED},
            format="json",
        )
        delete_response = self.client.delete(
            f"/api/collaborations/requests/{self.request.id}/"
        )

        self.assertEqual(patch_response.status_code, 405)
        self.assertEqual(delete_response.status_code, 405)
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.PENDING)

    def test_advertiser_can_list_and_retrieve_creator_directory(self):
        self.client.force_authenticate(self.advertiser)

        list_response = self.client.get("/api/collaborations/creators/")
        detail_response = self.client.get(
            f"/api/collaborations/creators/{self.creator.id}/"
        )

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(detail_response.status_code, 200)
        self.assertEqual(detail_response.data["id"], self.creator.id)

    def test_advertiser_cannot_delete_creator(self):
        self.client.force_authenticate(self.advertiser)

        response = self.client.delete(
            f"/api/collaborations/creators/{self.creator.id}/"
        )

        self.assertEqual(response.status_code, 405)
        self.assertTrue(User.objects.filter(pk=self.creator.id).exists())

    def test_advertiser_cannot_patch_creator_profile(self):
        original_location = self.creator.profile.location
        self.client.force_authenticate(self.advertiser)

        response = self.client.patch(
            f"/api/collaborations/creators/{self.creator.id}/",
            {"location": "Changed by advertiser"},
            format="json",
        )

        self.assertEqual(response.status_code, 405)
        self.creator.profile.refresh_from_db()
        self.assertEqual(self.creator.profile.location, original_location)

    def test_advertiser_cannot_create_or_replace_creator(self):
        self.client.force_authenticate(self.advertiser)
        original_count = User.objects.count()

        post_response = self.client.post(
            "/api/collaborations/creators/",
            {"email": "not-created@example.com"},
            format="json",
        )
        put_response = self.client.put(
            f"/api/collaborations/creators/{self.creator.id}/",
            {"location": "Changed by advertiser"},
            format="json",
        )

        self.assertEqual(post_response.status_code, 405)
        self.assertEqual(put_response.status_code, 405)
        self.assertEqual(User.objects.count(), original_count)

    def test_advertiser_cannot_patch_or_delete_deliverable(self):
        original_url = self.deliverable.content_url
        self.client.force_authenticate(self.advertiser)

        patch_response = self.client.patch(
            f"/api/collaborations/deliverables/{self.deliverable.id}/",
            {"content_url": "https://example.com/changed"},
            format="json",
        )
        delete_response = self.client.delete(
            f"/api/collaborations/deliverables/{self.deliverable.id}/"
        )

        self.assertEqual(patch_response.status_code, 405)
        self.assertEqual(delete_response.status_code, 405)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.content_url, original_url)
        self.assertTrue(Deliverable.objects.filter(pk=self.deliverable.id).exists())

    def test_advertiser_cannot_create_or_replace_deliverable(self):
        original_url = self.deliverable.content_url
        self.client.force_authenticate(self.advertiser)

        post_response = self.client.post(
            "/api/collaborations/deliverables/",
            {
                "title": "Not allowed",
                "deliverable_type": "Video",
                "content_url": "https://example.com/not-allowed",
            },
            format="json",
        )
        put_response = self.client.put(
            f"/api/collaborations/deliverables/{self.deliverable.id}/",
            {
                "title": "Not allowed",
                "deliverable_type": "Video",
                "content_url": "https://example.com/not-allowed",
            },
            format="json",
        )

        self.assertEqual(post_response.status_code, 405)
        self.assertEqual(put_response.status_code, 405)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.content_url, original_url)

    def test_advertiser_can_review_owned_deliverable(self):
        self.request.status = CollaborationRequest.Status.ACCEPTED
        self.request.save()
        self.deliverable.status = Deliverable.Status.SUBMITTED
        self.deliverable.submitted_at = timezone.now()
        self.deliverable.save()
        self.client.force_authenticate(self.advertiser)

        response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {"status": Deliverable.Status.APPROVED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.APPROVED)
        approved_at = self.deliverable.reviewed_at
        self.request.refresh_from_db()
        self.assertEqual(self.request.status, CollaborationRequest.Status.COMPLETED)

        repeated_response = self.client.post(
            f"/api/collaborations/deliverables/{self.deliverable.id}/review/",
            {
                "status": Deliverable.Status.REVISION_REQUESTED,
                "review_notes": "Try another version.",
            },
            format="json",
        )

        self.assertEqual(repeated_response.status_code, 409)
        self.deliverable.refresh_from_db()
        self.assertEqual(self.deliverable.status, Deliverable.Status.APPROVED)
        self.assertEqual(self.deliverable.reviewed_at, approved_at)

    def test_admin_cannot_use_advertiser_or_creator_endpoints(self):
        self.client.force_authenticate(self.admin)

        creator_response = self.client.get("/api/collaborations/creators/")
        deliverable_response = self.client.get("/api/collaborations/deliverables/")
        creator_workspace_response = self.client.get(
            "/api/collaborations/creator/requests/"
        )

        self.assertEqual(creator_response.status_code, 403)
        self.assertEqual(deliverable_response.status_code, 403)
        self.assertEqual(creator_workspace_response.status_code, 403)


class DeliverableStatusMigrationTests(TransactionTestCase):
    migrate_from = [("collaborations", "0004_alter_portfolioitem_id")]

    def test_legacy_deliverable_statuses_are_preserved(self):
        advertiser = User.objects.create_user(
            username="migration-advertiser",
            password="test-password",
        )
        creator = User.objects.create_user(
            username="migration-creator",
            password="test-password",
        )
        today = timezone.localdate()
        campaign = Campaign.objects.create(
            advertiser=advertiser,
            title="Migration test campaign",
            description="Migration test.",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=today,
            end_date=today + timedelta(days=7),
        )
        collaboration = CollaborationRequest.objects.create(
            advertiser=advertiser,
            creator=creator,
            campaign=campaign,
            proposed_deliverables="Review.",
            status=CollaborationRequest.Status.ACCEPTED,
        )
        legacy_statuses = (
            Deliverable.Status.SUBMITTED,
            Deliverable.Status.APPROVED,
            Deliverable.Status.REVISION_REQUESTED,
            Deliverable.Status.RESUBMITTED,
            Deliverable.Status.REJECTED,
        )
        submitted_at = timezone.now()
        legacy_ids = []
        for index, legacy_status in enumerate(legacy_statuses):
            deliverable = Deliverable.objects.create(
                collaboration=collaboration,
                title=f"Legacy deliverable {index}",
                deliverable_type="Video",
                content_url=f"https://example.com/legacy-{index}",
                status=legacy_status,
                submitted_at=submitted_at,
            )
            legacy_ids.append(deliverable.pk)

        executor = MigrationExecutor(connection)
        current_targets = executor.loader.graph.leaf_nodes()
        try:
            executor.migrate(self.migrate_from)
            historical_apps = executor.loader.project_state(
                self.migrate_from
            ).apps
            HistoricalDeliverable = historical_apps.get_model(
                "collaborations",
                "Deliverable",
            )
            self.assertEqual(
                list(
                    HistoricalDeliverable.objects.filter(pk__in=legacy_ids)
                    .order_by("pk")
                    .values_list("status", flat=True)
                ),
                list(legacy_statuses),
            )
        finally:
            MigrationExecutor(connection).migrate(current_targets)

        restored_migrations = MigrationExecutor(connection).loader.applied_migrations
        self.assertTrue(set(current_targets).issubset(restored_migrations))
        preserved_deliverables = Deliverable.objects.in_bulk(legacy_ids)
        self.assertEqual(
            [preserved_deliverables[item_id].status for item_id in legacy_ids],
            list(legacy_statuses),
        )
        self.assertTrue(
            all(
                item.submitted_at == submitted_at
                for item in preserved_deliverables.values()
            )
        )
        new_draft = Deliverable.objects.create(
            collaboration=collaboration,
            title="New draft",
            deliverable_type="Video",
        )
        self.assertEqual(new_draft.status, Deliverable.Status.DRAFT)
        self.assertIsNone(new_draft.submitted_at)
