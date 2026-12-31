from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework.test import APIClient, APITestCase

from accounts.models import UserProfile
from campaigns.models import Campaign, CampaignApplication
from collaborations.models import CollaborationRequest
from payments.models import (
    CollaborationAgreement,
    PaymentTransaction,
    CreatorEarning,
    Refund,
)
from reviews.models import Review


class AnalyticsTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = self.make_user("creator@analytics.test", UserProfile.Role.CREATOR, "Creator")
        self.other_creator = self.make_user("other@analytics.test", UserProfile.Role.CREATOR, "Other")
        self.advertiser = self.make_user("advertiser@analytics.test", UserProfile.Role.ADVERTISER)
        self.other_advertiser = self.make_user("other-ad@analytics.test", UserProfile.Role.ADVERTISER)
        self.admin = self.make_user("admin@analytics.test", UserProfile.Role.ADMIN)
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Analytics campaign",
            description="Campaign",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
            platforms=["YouTube"],
            budget=Decimal("1000.00"),
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
            status=Campaign.Status.PUBLISHED,
        )
        self.other_campaign = Campaign.objects.create(
            advertiser=self.other_advertiser,
            title="Other campaign",
            description="Campaign",
            objective="Sales",
            category="Fashion",
            target_audience="Users",
            platforms=["Instagram"],
            budget=Decimal("500.00"),
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
            status=Campaign.Status.DRAFT,
        )
        self.application = CampaignApplication.objects.create(
            campaign=self.campaign,
            creator=self.creator,
            proposal_message="Proposal",
            proposed_compensation=Decimal("250.00"),
            status=CampaignApplication.Status.ACCEPTED,
        )
        self.collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Video",
            budget=Decimal("250.00"),
            status=CollaborationRequest.Status.COMPLETED,
        )
        self.application.resulting_collaboration = self.collaboration
        self.application.save(update_fields=("resulting_collaboration",))

        self.agreement = CollaborationAgreement.objects.create(
            collaboration=self.collaboration,
            organization=self.advertiser,
            creator=self.creator,
            agreed_compensation=Decimal("250.00"),
            currency="USD",
            agreement_source="APPLICATION",
        )
        self.payment = PaymentTransaction.objects.create(
            agreement=self.agreement,
            payer=self.advertiser,
            payee=self.creator,
            gross_amount=Decimal("250.00"),
            currency="USD",
            platform_fee=Decimal("0.00"),
            net_creator_amount=Decimal("250.00"),
            payment_provider="fake",
            provider_transaction_reference="fake-success",
            idempotency_key="analytics-payment",
            status=PaymentTransaction.Status.SUCCEEDED,
        )
        CreatorEarning.objects.create(
            creator=self.creator,
            collaboration=self.collaboration,
            payment_transaction=self.payment,
            gross_amount=Decimal("250.00"),
            platform_fee=Decimal("0.00"),
            net_amount=Decimal("250.00"),
            currency="USD",
            status="AVAILABLE",
        )
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.advertiser,
            reviewee=self.creator,
            reviewer_role="ADVERTISER",
            rating=5,
            communication=5,
            creativity=5,
            reliability=5,
            professionalism=5,
            feedback="Excellent work.",
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )

    def make_user(self, email, role, creator_name=""):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            creator_display_name=creator_name,
            organization_name="Test Organization" if role == UserProfile.Role.ADVERTISER else "",
        )
        return user

    def test_creator_overview_returns_real_isolated_metrics(self):
        self.client.force_authenticate(self.creator)
        response = self.client.get("/api/analytics/creator/overview/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_collaborations"], 1)
        self.assertEqual(response.data["completed_collaborations"], 1)
        self.assertEqual(response.data["accepted_applications"], 1)
        self.assertEqual(response.data["earnings"]["confirmed_by_currency"]["USD"], "250.00")
        self.assertEqual(response.data["received_review_count"], 1)

    def test_creator_cannot_see_other_creator_analytics(self):
        self.client.force_authenticate(self.other_creator)
        response = self.client.get("/api/analytics/creator/overview/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_collaborations"], 0)
        self.assertEqual(response.data["received_review_count"], 0)

    def test_organization_overview_and_spending_are_owner_scoped(self):
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role="CREATOR",
            rating=4,
            feedback="Clear brief and prompt payment.",
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        self.client.force_authenticate(self.advertiser)
        overview = self.client.get("/api/analytics/organization/overview/")
        spending = self.client.get("/api/analytics/organization/spending/")
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.data["campaigns"]["total"], 1)
        self.assertEqual(overview.data["applications"]["conversion_rate"], 100.0)
        self.assertEqual(spending.data["successful_spending_by_currency"]["USD"], "250.00")
        self.assertEqual(overview.data["reviews"]["total_reviews"], 1)
        self.assertEqual(overview.data["reviews"]["rating_distribution"]["4"], 1)
        self.assertEqual(
            overview.data["reviews"]["recent_feedback"][0]["feedback"],
            "Clear brief and prompt payment.",
        )

        self.client.force_authenticate(self.other_advertiser)
        cross = self.client.get("/api/analytics/organization/spending/")
        self.assertEqual(cross.data["successful_spending_by_currency"], {})

    def test_campaign_analytics_only_returns_owned_campaign(self):
        self.client.force_authenticate(self.advertiser)
        owned = self.client.get(f"/api/analytics/campaigns/{self.campaign.pk}/")
        self.assertEqual(owned.status_code, 200)
        self.assertEqual(owned.data["applications"]["total"], 1)
        self.assertEqual(owned.data["collaborations"]["completed"], 1)

        other = self.client.get(f"/api/analytics/campaigns/{self.other_campaign.pk}/")
        self.assertEqual(other.status_code, 404)

    def test_admin_requires_admin_role_and_returns_platform_totals(self):
        self.client.force_authenticate(self.creator)
        forbidden = self.client.get("/api/analytics/admin/overview/")
        self.assertEqual(forbidden.status_code, 403)

        self.client.force_authenticate(self.admin)
        response = self.client.get("/api/analytics/admin/overview/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["registered_creators"], 2)
        self.assertEqual(response.data["registered_organizations"], 2)
        self.assertEqual(response.data["campaign_totals"]["total"], 2)

    def test_invalid_and_excessive_date_ranges_are_rejected(self):
        self.client.force_authenticate(self.creator)
        invalid = self.client.get(
            "/api/analytics/creator/overview/",
            {"period": "365d"},
        )
        self.assertEqual(invalid.status_code, 400)

        excessive = self.client.get(
            "/api/analytics/creator/overview/",
            {"start_date": "2025-01-01", "end_date": "2026-12-31"},
        )
        self.assertEqual(excessive.status_code, 400)

    def test_empty_creator_and_hidden_review_state(self):
        hidden_campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Hidden review campaign",
            description="Campaign",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
            platforms=["YouTube"],
            budget=Decimal("100.00"),
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
            status=Campaign.Status.COMPLETED,
        )
        hidden_collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=hidden_campaign,
            proposed_deliverables="Video",
            budget=Decimal("100.00"),
            status=CollaborationRequest.Status.COMPLETED,
        )
        hidden = Review.objects.create(
            collaboration=hidden_collaboration,
            reviewer=self.advertiser,
            reviewee=self.other_creator,
            reviewer_role="ADVERTISER",
            rating=1,
            professionalism=1,
            communication=1,
            reliability=1,
            creativity=1,
            moderation_status=Review.ModerationStatus.HIDDEN,
        )
        self.client.force_authenticate(self.other_creator)
        reviews = self.client.get("/api/analytics/creator/reviews/")
        self.assertEqual(reviews.status_code, 200)
        self.assertEqual(reviews.data["average_rating"], None)
        self.assertEqual(reviews.data["total_reviews"], 0)
        self.assertNotIn(hidden.pk, [item["id"] for item in reviews.data["recent_reviews"]])

    def test_creator_review_analytics_include_only_published_reputation(self):
        hidden_collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Hidden work",
            status=CollaborationRequest.Status.COMPLETED,
        )
        Review.objects.create(
            collaboration=hidden_collaboration,
            reviewer=self.advertiser,
            reviewee=self.creator,
            reviewer_role="ADVERTISER",
            rating=1,
            feedback="Private moderation case.",
            moderation_status=Review.ModerationStatus.HIDDEN,
        )
        self.client.force_authenticate(self.creator)
        response = self.client.get("/api/analytics/creator/reviews/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_reviews"], 1)
        self.assertEqual(response.data["rating_distribution"]["5"], 1)
        self.assertEqual(response.data["recent_feedback"][0]["feedback"], "Excellent work.")
        self.assertNotIn(
            "Private moderation case.",
            str(response.data["recent_feedback"]),
        )

    def test_organization_review_analytics_exclude_unpublished_reviews(self):
        self.client.force_authenticate(self.creator)
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.other_creator,
            campaign=self.campaign,
            proposed_deliverables="Work",
            status=CollaborationRequest.Status.COMPLETED,
        )
        Review.objects.create(
            collaboration=collaboration,
            reviewer=self.other_creator,
            reviewee=self.advertiser,
            reviewer_role="CREATOR",
            rating=1,
            feedback="Not public.",
            moderation_status=Review.ModerationStatus.HIDDEN,
        )
        Review.objects.create(
            collaboration=self.collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role="CREATOR",
            rating=4,
            feedback="Clear brief and prompt payment.",
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        self.client.force_authenticate(self.advertiser)
        response = self.client.get("/api/analytics/organization/overview/")
        self.assertEqual(response.status_code, 200)
        reputation = response.data["reviews"]
        self.assertEqual(reputation["total_reviews"], 1)
        self.assertEqual(reputation["rating_distribution"]["4"], 1)
        self.assertEqual(reputation["recent_feedback"][0]["feedback"], "Clear brief and prompt payment.")
        self.assertNotIn("Not public.", str(reputation))
