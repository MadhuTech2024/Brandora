from datetime import date

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from campaigns.models import Campaign, CampaignApplication
from collaborations.models import CollaborationRequest
from moderation.models import ModerationAction, ModerationAuditEvent
from moderation.services import apply_moderation_action
from notifications.models import ApplicationNotification

from .models import Review


class ReviewApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.creator = self.make_user(
            "creator@example.test",
            UserProfile.Role.CREATOR,
            creator_name="Test Creator",
        )
        self.advertiser = self.make_user(
            "advertiser@example.test",
            UserProfile.Role.ADVERTISER,
            organization_name="Test Organization",
        )
        AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Test Organization",
            visibility=AdvertiserProfile.Visibility.PUBLIC,
        )
        self.creator.profile.visibility = UserProfile.Visibility.PUBLIC
        self.creator.profile.save(update_fields=("visibility",))
        self.other_creator = self.make_user(
            "other@example.test",
            UserProfile.Role.CREATOR,
            creator_name="Other Creator",
        )
        self.admin = self.make_user(
            "admin@example.test",
            UserProfile.Role.ADMIN,
        )
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Campaign",
            description="Description",
            objective="Awareness",
            category="Technology",
            target_audience="Professionals",
            platforms=["YouTube"],
            budget=1000,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 2, 1),
        )
        self.collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="One video",
            status=CollaborationRequest.Status.COMPLETED,
        )

    def make_user(self, email, role, creator_name="", organization_name=""):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            creator_display_name=creator_name,
            organization_name=organization_name,
        )
        return user

    def creator_payload(self, rating=5, feedback="Good experience"):
        return {
            "collaboration": self.collaboration.pk,
            "rating": rating,
            "feedback": feedback,
            "dimensions": {
                "communication": rating,
                "payment_experience": rating,
                "brief_clarity": rating,
                "professionalism": rating,
            },
        }

    def advertiser_payload(self, rating=5, feedback="Strong creator"):
        return {
            "collaboration": self.collaboration.pk,
            "rating": rating,
            "feedback": feedback,
            "dimensions": {
                "content_quality": rating,
                "creativity": rating,
                "communication": rating,
                "reliability": rating,
                "professionalism": rating,
            },
        }

    def test_anonymous_submission_is_rejected(self):
        response = self.client.post("/api/reviews/", self.creator_payload(), format="json")
        self.assertEqual(response.status_code, 401)

    def test_creator_can_submit_pending_review_and_advertiser_publishes_it_mutually(self):
        self.client.force_authenticate(self.creator)
        first = self.client.post("/api/reviews/", self.creator_payload(), format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.data["visibility"], "pending")
        review = Review.objects.get(pk=first.data["review"]["id"])
        self.assertEqual(review.moderation_status, Review.ModerationStatus.PENDING)

        self.client.force_authenticate(self.advertiser)
        second = self.client.post(
            "/api/reviews/",
            self.advertiser_payload(),
            format="json",
        )
        self.assertEqual(second.status_code, 201)
        self.assertEqual(second.data["visibility"], "published")
        self.assertEqual(
            Review.objects.filter(
                collaboration=self.collaboration,
                moderation_status=Review.ModerationStatus.PUBLISHED,
            ).count(),
            2,
        )
        self.assertEqual(
            ApplicationNotification.objects.filter(
                event_type=ApplicationNotification.EventType.REVIEW_PUBLISHED
            ).count(),
            2,
        )

    def test_duplicate_review_is_rejected(self):
        self.client.force_authenticate(self.creator)
        first = self.client.post("/api/reviews/", self.creator_payload(), format="json")
        second = self.client.post("/api/reviews/", self.creator_payload(rating=4), format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)

    def test_optional_dimensions_can_be_omitted(self):
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            "/api/reviews/",
            {"collaboration": self.collaboration.pk, "rating": 4},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        review = Review.objects.get(pk=response.data["review"]["id"])
        self.assertIsNone(review.communication)
        self.assertIsNone(review.payment_experience)
        self.assertIsNone(review.brief_clarity)
        self.assertIsNone(review.professionalism)

    def test_organization_can_submit_without_optional_dimensions(self):
        self.client.force_authenticate(self.advertiser)
        response = self.client.post(
            "/api/reviews/",
            {"collaboration": self.collaboration.pk, "rating": 4},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        review = Review.objects.get(pk=response.data["review"]["id"])
        self.assertIsNone(review.content_quality)
        self.assertIsNone(review.creativity)
        self.assertIsNone(review.reliability)

    def test_database_constraints_reject_duplicate_and_out_of_range_reviews(self):
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=5,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Review.objects.create(
                    collaboration=self.collaboration,
                    reviewer=self.creator,
                    reviewee=self.advertiser,
                    reviewer_role=Review.ReviewerRole.CREATOR,
                    rating=4,
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Review.objects.create(
                    collaboration=self.collaboration,
                    reviewer=self.other_creator,
                    reviewee=self.advertiser,
                    reviewer_role=Review.ReviewerRole.CREATOR,
                    rating=6,
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Review.objects.create(
                    collaboration=self.collaboration,
                    reviewer=self.other_creator,
                    reviewee=self.advertiser,
                    reviewer_role=Review.ReviewerRole.CREATOR,
                    rating=5,
                    communication=6,
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Review.objects.create(
                    collaboration=self.collaboration,
                    reviewer=self.other_creator,
                    reviewee=self.other_creator,
                    reviewer_role=Review.ReviewerRole.CREATOR,
                    rating=5,
                )

    def test_unrelated_user_is_rejected(self):
        self.client.force_authenticate(self.other_creator)
        response = self.client.post(
            "/api/reviews/",
            self.creator_payload(),
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_admin_cannot_bypass_participation(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(
            "/api/reviews/",
            self.creator_payload(),
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_incomplete_cancelled_and_rejected_collaborations_are_ineligible(self):
        for incomplete_status in (
            CollaborationRequest.Status.PENDING,
            CollaborationRequest.Status.ACCEPTED,
            CollaborationRequest.Status.IN_PROGRESS,
            CollaborationRequest.Status.SUBMITTED,
            CollaborationRequest.Status.REVISION_REQUESTED,
            CollaborationRequest.Status.REJECTED,
            "CANCELLED",
        ):
            incomplete_campaign = Campaign.objects.create(
                advertiser=self.advertiser,
                title=f"Incomplete {incomplete_status}",
                description="Description",
                objective="Awareness",
                category="Technology",
                target_audience="Professionals",
                platforms=["YouTube"],
                budget=100,
                start_date=date(2026, 1, 1),
                end_date=date(2026, 2, 1),
            )
            collaboration = CollaborationRequest.objects.create(
                advertiser=self.advertiser,
                creator=self.creator,
                campaign=incomplete_campaign,
                proposed_deliverables="Incomplete",
                status=incomplete_status,
            )
            payload = self.creator_payload()
            payload["collaboration"] = collaboration.pk
            self.client.force_authenticate(self.creator)
            response = self.client.post("/api/reviews/", payload, format="json")
            self.assertIn(response.status_code, (400,))

    def test_invalid_rating_and_dimensions_are_rejected(self):
        self.client.force_authenticate(self.creator)
        invalid_rating = self.creator_payload(rating=6)
        response = self.client.post("/api/reviews/", invalid_rating, format="json")
        self.assertEqual(response.status_code, 400)

        invalid_dimensions = self.creator_payload()
        invalid_dimensions["dimensions"]["creativity"] = 5
        invalid_dimensions["dimensions"].pop("payment_experience")
        response = self.client.post(
            "/api/reviews/",
            invalid_dimensions,
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_excessive_feedback_is_rejected(self):
        self.client.force_authenticate(self.creator)
        payload = self.creator_payload(feedback="x" * 1001)
        response = self.client.post("/api/reviews/", payload, format="json")
        self.assertEqual(response.status_code, 400)

    def test_pending_and_hidden_reviews_are_excluded_from_profile_and_summary(self):
        pending = Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=1,
            communication=1,
            payment_experience=1,
            brief_clarity=1,
            professionalism=1,
            moderation_status=Review.ModerationStatus.PENDING,
        )
        hidden = Review.objects.create(
            collaboration=(
                CollaborationRequest.objects.create(
                    advertiser=self.advertiser,
                    creator=self.other_creator,
                    campaign=self.campaign,
                    proposed_deliverables="Hidden",
                    status=CollaborationRequest.Status.COMPLETED,
                )
            ),
            reviewer=self.other_creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=5,
            communication=5,
            payment_experience=5,
            brief_clarity=5,
            professionalism=5,
            moderation_status=Review.ModerationStatus.HIDDEN,
        )
        response = self.client.get(
            f"/api/reviews/profiles/{self.advertiser.pk}/"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 0)
        self.assertEqual(response.data["reputation"]["review_count"], 0)
        self.assertIsNone(response.data["reputation"]["average_rating"])
        self.assertNotIn(pending.pk, [item["id"] for item in response.data["results"]])
        self.assertNotIn(hidden.pk, [item["id"] for item in response.data["results"]])

    def test_published_reviews_contribute_to_distribution_and_dimensions(self):
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=4,
            communication=5,
            payment_experience=3,
            brief_clarity=4,
            professionalism=5,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        other_collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=self.campaign,
            proposed_deliverables="Second video",
            status=CollaborationRequest.Status.COMPLETED,
        )
        Review.objects.create(
            collaboration=other_collaboration,
            reviewer=self.other_creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=5,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        response = self.client.get(
            f"/api/reviews/profiles/{self.advertiser.pk}/"
        )
        self.assertEqual(response.status_code, 200)
        reputation = response.data["reputation"]
        self.assertEqual(reputation["review_count"], 2)
        self.assertEqual(reputation["rating_distribution"]["4"], 1)
        self.assertEqual(reputation["rating_distribution"]["5"], 1)
        self.assertEqual(reputation["dimensions"]["communication"], 5.0)

        filtered = self.client.get(
            f"/api/reviews/profiles/{self.advertiser.pk}/",
            {"rating": "4", "limit": 1},
        )
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(filtered.data["count"], 1)
        self.assertEqual(len(filtered.data["results"]), 1)
        self.assertEqual(filtered.data["results"][0]["rating"], 4)
        self.assertIsNone(filtered.data["next"])

        invalid_filter = self.client.get(
            f"/api/reviews/profiles/{self.advertiser.pk}/",
            {"rating": "6"},
        )
        self.assertEqual(invalid_filter.status_code, 400)

    def test_public_reviews_do_not_expose_private_account_identifiers(self):
        unnamed_creator = self.make_user(
            "private-label@example.test",
            UserProfile.Role.CREATOR,
        )
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=unnamed_creator,
            campaign=self.campaign,
            proposed_deliverables="Video",
            status=CollaborationRequest.Status.COMPLETED,
        )
        Review.objects.create(
            collaboration=collaboration,
            reviewer=unnamed_creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=5,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        response = self.client.get(f"/api/reviews/profiles/{self.advertiser.pk}/")
        self.assertEqual(response.status_code, 200)
        result = response.data["results"][0]
        self.assertEqual(result["reviewer_name"], "Creator")
        self.assertEqual(result["review_direction"], "CREATOR_TO_ORGANIZATION")
        self.assertNotIn("reviewer", result)
        self.assertNotIn("reviewee", result)
        self.assertNotIn("collaboration", result)
        self.assertNotIn("moderation_status", result)
        self.assertNotIn("private-label@example.test", str(response.data))

    def test_pending_review_detail_is_visible_only_to_its_author(self):
        review = Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=4,
        )
        self.client.force_authenticate(self.creator)
        author_response = self.client.get(f"/api/reviews/{review.pk}/")
        self.assertEqual(author_response.status_code, 200)
        self.assertEqual(author_response.data["moderation_status"], "PENDING")

        self.client.force_authenticate(self.advertiser)
        recipient_response = self.client.get(f"/api/reviews/{review.pk}/")
        self.assertEqual(recipient_response.status_code, 404)

    def test_private_profile_reviews_follow_profile_visibility(self):
        self.creator.profile.visibility = UserProfile.Visibility.PRIVATE
        self.creator.profile.save(update_fields=("visibility",))
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.advertiser,
            reviewee=self.creator,
            reviewer_role=Review.ReviewerRole.ADVERTISER,
            rating=5,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        anonymous_response = self.client.get(
            f"/api/reviews/profiles/{self.creator.pk}/"
        )
        self.assertEqual(anonymous_response.status_code, 404)

        self.client.force_authenticate(self.other_creator)
        unrelated_response = self.client.get(
            f"/api/reviews/profiles/{self.creator.pk}/"
        )
        self.assertEqual(unrelated_response.status_code, 404)

        self.client.force_authenticate(self.creator)
        owner_response = self.client.get(
            f"/api/reviews/profiles/{self.creator.pk}/"
        )
        self.assertEqual(owner_response.status_code, 200)

    def test_eligibility_excludes_already_reviewed_and_incomplete_collaborations(self):
        self.client.force_authenticate(self.creator)
        before = self.client.get("/api/reviews/eligibility/")
        self.assertEqual(before.status_code, 200)
        self.assertEqual(before.data["count"], 1)

        self.client.post("/api/reviews/", self.creator_payload(), format="json")
        after = self.client.get("/api/reviews/eligibility/")
        self.assertEqual(after.data["count"], 0)

    def test_rejected_and_withdrawn_applications_do_not_create_review_eligibility(self):
        applicant = self.make_user(
            "application-only@example.test",
            UserProfile.Role.CREATOR,
        )
        for status in (
            CampaignApplication.Status.REJECTED,
            CampaignApplication.Status.WITHDRAWN,
        ):
            campaign = Campaign.objects.create(
                advertiser=self.advertiser,
                title=f"{status} application",
                description="Description",
                objective="Awareness",
                category="Technology",
                target_audience="Professionals",
                platforms=["YouTube"],
                budget=100,
                start_date=date(2026, 1, 1),
                end_date=date(2026, 2, 1),
            )
            CampaignApplication.objects.create(
                campaign=campaign,
                creator=applicant,
                proposal_message="Proposal",
                status=status,
            )
        self.client.force_authenticate(applicant)
        response = self.client.get("/api/reviews/eligibility/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 0)

    def test_collaboration_lists_expose_accurate_review_eligibility(self):
        self.client.force_authenticate(self.creator)
        creator_list = self.client.get(
            "/api/collaborations/creator/requests/",
            {"status": "COMPLETED"},
        )
        self.assertEqual(creator_list.status_code, 200)
        self.assertEqual(creator_list.data["results"][0]["review_eligibility"], "ELIGIBLE")

        self.client.force_authenticate(self.advertiser)
        advertiser_list = self.client.get(
            "/api/collaborations/requests/",
            {"status": "COMPLETED"},
        )
        self.assertEqual(advertiser_list.status_code, 200)
        self.assertEqual(advertiser_list.data["results"][0]["review_eligibility"], "ELIGIBLE")

        self.client.force_authenticate(self.creator)
        self.client.post("/api/reviews/", self.creator_payload(), format="json")
        creator_list = self.client.get(
            "/api/collaborations/creator/requests/",
            {"status": "COMPLETED"},
        )
        self.assertEqual(creator_list.data["results"][0]["review_eligibility"], "SUBMITTED")

    def test_submitted_and_received_lists_are_recipient_scoped(self):
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=5,
            communication=5,
            payment_experience=5,
            brief_clarity=5,
            professionalism=5,
            moderation_status=Review.ModerationStatus.PENDING,
        )
        self.client.force_authenticate(self.creator)
        submitted = self.client.get("/api/reviews/me/submitted/")
        self.assertEqual(submitted.status_code, 200)
        self.assertEqual(submitted.data["count"], 1)

        self.client.force_authenticate(self.advertiser)
        received = self.client.get("/api/reviews/me/received/")
        self.assertEqual(received.status_code, 200)
        self.assertEqual(received.data["count"], 0)

    def test_notification_is_idempotent(self):
        self.client.force_authenticate(self.creator)
        self.client.post("/api/reviews/", self.creator_payload(), format="json")
        self.client.force_authenticate(self.advertiser)
        self.client.post("/api/reviews/", self.advertiser_payload(), format="json")
        self.client.post("/api/reviews/", self.advertiser_payload(), format="json")
        count = ApplicationNotification.objects.filter(
            event_type=ApplicationNotification.EventType.REVIEW_PUBLISHED
        ).count()
        self.assertEqual(count, 2)

    def test_review_moderation_is_audited_and_notifies_author_without_reason(self):
        review = Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=4,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        action, audit = apply_moderation_action(
            administrator=self.admin,
            report=None,
            action_type=ModerationAction.ActionType.HIDE_REVIEW,
            target_type="REVIEW",
            target_id=review.pk,
            reason="Private moderator note",
        )
        self.assertEqual(audit.action_id, action.pk)
        self.assertEqual(
            review.__class__.objects.get(pk=review.pk).moderation_status,
            Review.ModerationStatus.HIDDEN,
        )
        author_notification = ApplicationNotification.objects.get(
            recipient=self.creator,
            event_key=f"moderation:{action.pk}:reviewer",
        )
        self.assertEqual(
            author_notification.related_entity_type,
            ApplicationNotification.RelatedEntityType.REVIEW,
        )
        self.assertNotIn("Private moderator note", author_notification.description)
        self.assertEqual(
            ModerationAuditEvent.objects.get(pk=audit.pk).reason,
            "Private moderator note",
        )

    def test_review_submission_throttle_enforces_ten_per_hour_limit(self):
        self.client.force_authenticate(self.creator)
        for _ in range(10):
            response = self.client.post(
                "/api/reviews/",
                self.creator_payload(rating=99),
                format="json",
            )
            self.assertEqual(response.status_code, 400)

        throttled = self.client.post(
            "/api/reviews/",
            self.creator_payload(),
            format="json",
        )
        self.assertEqual(throttled.status_code, 429)
