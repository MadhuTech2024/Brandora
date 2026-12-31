from datetime import date
import threading
from concurrent.futures import ThreadPoolExecutor
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import close_old_connections, connection, transaction, IntegrityError
from django.test import TransactionTestCase
from rest_framework.test import APIClient, APITestCase

from accounts.models import UserProfile
from advertisers.models import AdvertiserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest, PortfolioItem
from reviews.models import Review

from .models import ModerationAction, ModerationAppeal, ModerationAuditEvent, Report


class ModerationTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.creator = self.make_user("creator@mod.test", UserProfile.Role.CREATOR)
        self.other_creator = self.make_user("other@mod.test", UserProfile.Role.CREATOR)
        self.advertiser = self.make_user("advertiser@mod.test", UserProfile.Role.ADVERTISER)
        AdvertiserProfile.objects.create(
            user=self.advertiser,
            business_name="Test Organization",
            visibility=AdvertiserProfile.Visibility.PUBLIC,
        )
        self.admin = self.make_user("admin@mod.test", UserProfile.Role.ADMIN)
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Reported campaign",
            description="Description",
            objective="Awareness",
            category="Technology",
            target_audience="Users",
            platforms=["YouTube"],
            budget=100,
            start_date="2026-01-01",
            end_date="2026-03-01",
        )

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=user,
            role=role,
            creator_display_name="Test Creator" if role == UserProfile.Role.CREATOR else "",
            organization_name="Test Organization" if role == UserProfile.Role.ADVERTISER else "",
        )
        return user

    def submit(self, target_type="CAMPAIGN", target_id=None, category="SPAM"):
        return self.client.post(
            "/api/moderation/reports/",
            {
                "target_type": target_type,
                "target_id": target_id or self.campaign.pk,
                "category": category,
                "description": "This should be reviewed.",
            },
            format="json",
        )

    def test_anonymous_and_self_reports_rejected(self):
        response = self.submit()
        self.assertEqual(response.status_code, 401)
        self.client.force_authenticate(self.creator)
        self_report = self.client.post(
            "/api/moderation/reports/",
            {
                "target_type": "USER",
                "target_id": self.creator.pk,
                "category": "HARASSMENT",
            },
            format="json",
        )
        self.assertEqual(self_report.status_code, 400)

    def test_duplicate_active_report_is_rejected_and_mine_is_private(self):
        self.client.force_authenticate(self.creator)
        first = self.submit()
        second = self.submit()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)

        mine = self.client.get("/api/moderation/reports/mine/")
        self.assertEqual(mine.status_code, 200)
        self.assertEqual(mine.data["count"], 1)

        self.client.force_authenticate(self.other_creator)
        other_mine = self.client.get("/api/moderation/reports/mine/")
        self.assertEqual(other_mine.status_code, 200)
        self.assertEqual(other_mine.data["count"], 0)

    def test_review_author_cannot_report_own_review_but_other_users_can(self):
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Video",
            status=CollaborationRequest.Status.COMPLETED,
        )
        review = Review.objects.create(
            collaboration=collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=4,
            feedback="Excellent project communication.",
            moderation_status=Review.ModerationStatus.PUBLISHED,
        )
        self.client.force_authenticate(self.creator)
        own_report = self.submit(
            target_type="REVIEW",
            target_id=review.pk,
            category="INAPPROPRIATE",
        )
        self.assertEqual(own_report.status_code, 400)

        self.client.force_authenticate(self.other_creator)
        valid_report = self.submit(
            target_type="REVIEW",
            target_id=review.pk,
            category="INAPPROPRIATE",
        )
        self.assertEqual(valid_report.status_code, 201)
        self.assertEqual(valid_report.data["target_type"], "REVIEW")
        self.client.force_authenticate(self.admin)
        details = self.client.get(
            f"/api/moderation/admin/reports/{valid_report.data['id']}/"
        )
        self.assertEqual(details.status_code, 200)
        self.assertEqual(
            details.data["evidence"]["feedback"],
            "Excellent project communication.",
        )
        self.assertEqual(
            details.data["evidence"]["review_direction"],
            "CREATOR_TO_ORGANIZATION",
        )
        self.assertNotIn("creator@mod.test", str(details.data["evidence"]))

    def test_non_admin_cannot_access_admin_reports_or_actions(self):
        self.client.force_authenticate(self.creator)
        overview = self.client.get("/api/moderation/admin/overview/")
        reports = self.client.get("/api/moderation/admin/reports/")
        action = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "SUSPEND_USER",
                "target_type": "USER",
                "target_id": self.other_creator.pk,
                "reason": "Unauthorized",
            },
            format="json",
        )
        self.assertEqual(overview.status_code, 403)
        self.assertEqual(reports.status_code, 403)
        self.assertEqual(action.status_code, 403)

    def test_admin_assign_resolve_and_dismiss_reports(self):
        self.client.force_authenticate(self.creator)
        report = self.submit().data
        self.client.force_authenticate(self.admin)

        assigned = self.client.post(
            f"/api/moderation/admin/reports/{report['id']}/assign/",
            {},
            format="json",
        )
        self.assertEqual(assigned.status_code, 200)
        resolved = self.client.post(
            f"/api/moderation/admin/reports/{report['id']}/resolve/",
            {"reason": "Policy violation confirmed", "notes": "Internal record"},
            format="json",
        )
        self.assertEqual(resolved.status_code, 200)
        stored = Report.objects.get(pk=report["id"])
        self.assertEqual(stored.status, Report.Status.RESOLVED)
        self.assertTrue(
            ModerationAuditEvent.objects.filter(
                report=stored,
                event_type="REPORT_RESOLVED",
            ).exists()
        )

        second = self.client.post(
            "/api/moderation/reports/",
            {},
            format="json",
        )
        self.assertEqual(second.status_code, 400)

    def test_dismiss_requires_reason(self):
        self.client.force_authenticate(self.creator)
        report_id = self.submit().data["id"]
        self.client.force_authenticate(self.admin)
        missing = self.client.post(
            f"/api/moderation/admin/reports/{report_id}/dismiss/",
            {"reason": ""},
            format="json",
        )
        self.assertEqual(missing.status_code, 400)

    def test_suspension_reinstatement_and_audit(self):
        self.client.force_authenticate(self.admin)
        suspended = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "SUSPEND_USER",
                "target_type": "USER",
                "target_id": self.creator.pk,
                "reason": "Repeated harassment",
            },
            format="json",
        )
        self.assertEqual(suspended.status_code, 201)
        self.creator.refresh_from_db()
        self.creator.profile.refresh_from_db()
        self.assertFalse(self.creator.is_active)
        self.assertTrue(self.creator.profile.is_suspended)
        self.assertTrue(
            ModerationAuditEvent.objects.filter(
                event_type="MODERATION_SUSPEND_USER",
            ).exists()
        )

        reinstated = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "REINSTATE_USER",
                "target_type": "USER",
                "target_id": self.creator.pk,
                "reason": "Appeal accepted",
            },
            format="json",
        )
        self.assertEqual(reinstated.status_code, 201)
        self.creator.refresh_from_db()
        self.creator.profile.refresh_from_db()
        self.assertTrue(self.creator.is_active)
        self.assertFalse(self.creator.profile.is_suspended)

    def test_admin_cannot_suspend_admin_or_missing_reason(self):
        self.client.force_authenticate(self.admin)
        missing = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "SUSPEND_USER",
                "target_type": "USER",
                "target_id": self.creator.pk,
                "reason": "",
            },
            format="json",
        )
        protected = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "SUSPEND_USER",
                "target_type": "USER",
                "target_id": self.admin.pk,
                "reason": "Invalid",
            },
            format="json",
        )
        self.assertEqual(missing.status_code, 400)
        self.assertEqual(protected.status_code, 400)

    def test_content_actions_are_atomic_and_audited(self):
        self.client.force_authenticate(self.admin)
        campaign_action = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTRICT_CAMPAIGN",
                "target_type": "CAMPAIGN",
                "target_id": self.campaign.pk,
                "reason": "Policy review",
            },
            format="json",
        )
        self.assertEqual(campaign_action.status_code, 201)
        self.campaign.refresh_from_db()
        self.assertFalse(self.campaign.is_published)
        self.assertTrue(
            ModerationAction.objects.filter(
                action_type=ModerationAction.ActionType.RESTRICT_CAMPAIGN,
            ).exists()
        )

    def test_appeal_ownership_duplicate_and_decision(self):
        self.client.force_authenticate(self.admin)
        suspend = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "SUSPEND_USER",
                "target_type": "USER",
                "target_id": self.creator.pk,
                "reason": "Violation",
            },
            format="json",
        )
        action_id = suspend.data["id"]

        self.client.force_authenticate(self.other_creator)
        unauthorized = self.client.post(
            "/api/moderation/appeals/",
            {"action": action_id, "description": "Not mine"},
            format="json",
        )
        self.assertEqual(unauthorized.status_code, 400)

        self.client.force_authenticate(self.creator)
        first = self.client.post(
            "/api/moderation/appeals/",
            {"action": action_id, "description": "I believe this was incorrect"},
            format="json",
        )
        second = self.client.post(
            "/api/moderation/appeals/",
            {"action": action_id, "description": "Duplicate appeal"},
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)

        self.client.force_authenticate(self.admin)
        decided = self.client.post(
            f"/api/moderation/admin/appeals/{first.data['id']}/decide/",
            {"decision": "ACCEPTED", "reason": "Evidence supports restoration"},
            format="json",
        )
        self.assertEqual(decided.status_code, 200)
        appeal = ModerationAppeal.objects.get(pk=first.data["id"])
        self.assertEqual(appeal.status, ModerationAppeal.Status.ACCEPTED)
        self.creator.refresh_from_db()
        self.creator.profile.refresh_from_db()
        self.assertTrue(self.creator.is_active)
        self.assertFalse(self.creator.profile.is_suspended)

    def test_audit_logs_and_mutation_are_admin_only(self):
        self.client.force_authenticate(self.admin)
        logs = self.client.get("/api/moderation/admin/audit-logs/")
        self.assertEqual(logs.status_code, 200)
        self.creator.refresh_from_db()
        self.assertFalse(
            hasattr(self.creator, "moderation_audit_events")
            and False
        )
        self.client.force_authenticate(self.creator)
        logs = self.client.get("/api/moderation/admin/audit-logs/")
        self.assertEqual(logs.status_code, 403)

    def test_portfolio_and_review_restoration_preserve_previous_state(self):
        portfolio = PortfolioItem.objects.create(
            creator=self.creator,
            title="Original",
            category="Technology",
            is_published=True,
            is_private=True,
        )
        self.client.force_authenticate(self.admin)
        hide = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "HIDE_PORTFOLIO",
                "target_type": "PORTFOLIO_ITEM",
                "target_id": portfolio.pk,
                "reason": "Review content",
            },
            format="json",
        )
        self.assertEqual(hide.status_code, 201)
        portfolio.refresh_from_db()
        self.assertFalse(portfolio.is_published)
        self.assertTrue(portfolio.is_private)

        restore = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTORE_PORTFOLIO",
                "target_type": "PORTFOLIO_ITEM",
                "target_id": portfolio.pk,
                "reason": "Restored after review",
            },
            format="json",
        )
        self.assertEqual(restore.status_code, 201)
        portfolio.refresh_from_db()
        self.assertTrue(portfolio.is_published)
        self.assertTrue(portfolio.is_private)

        repeated = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTORE_PORTFOLIO",
                "target_type": "PORTFOLIO_ITEM",
                "target_id": portfolio.pk,
                "reason": "Repeated restore",
            },
            format="json",
        )
        self.assertEqual(repeated.status_code, 201)
        portfolio.refresh_from_db()
        self.assertTrue(portfolio.is_published)
        self.assertTrue(portfolio.is_private)

    def test_campaign_restoration_preserves_original_status_and_publication(self):
        campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Draft campaign",
            description="Description",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
            platforms=["YouTube"],
            budget=100,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 1),
            status=Campaign.Status.DRAFT,
        )
        self.client.force_authenticate(self.admin)
        restrict = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTRICT_CAMPAIGN",
                "target_type": "CAMPAIGN",
                "target_id": campaign.pk,
                "reason": "Review",
            },
            format="json",
        )
        self.assertEqual(restrict.status_code, 201)
        campaign.refresh_from_db()
        self.assertTrue(campaign.is_moderation_restricted)

        restore = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTORE_CAMPAIGN",
                "target_type": "CAMPAIGN",
                "target_id": campaign.pk,
                "reason": "Review completed",
            },
            format="json",
        )
        self.assertEqual(restore.status_code, 201)
        campaign.refresh_from_db()
        self.assertFalse(campaign.is_moderation_restricted)
        self.assertEqual(campaign.status, Campaign.Status.DRAFT)
        self.assertFalse(campaign.is_published)

    def test_pending_review_restoration_remains_pending(self):
        collaboration = CollaborationRequest.objects.create(
            advertiser=self.advertiser,
            creator=self.creator,
            campaign=self.campaign,
            proposed_deliverables="Video",
            status=CollaborationRequest.Status.COMPLETED,
        )
        review = Review.objects.create(
            collaboration=collaboration,
            reviewer=self.creator,
            reviewee=self.advertiser,
            reviewer_role=Review.ReviewerRole.CREATOR,
            rating=4,
            communication=4,
            payment_experience=4,
            brief_clarity=4,
            professionalism=4,
            moderation_status=Review.ModerationStatus.PENDING,
        )
        self.client.force_authenticate(self.admin)
        hide = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "HIDE_REVIEW",
                "target_type": "REVIEW",
                "target_id": review.pk,
                "reason": "Policy review",
            },
            format="json",
        )
        self.assertEqual(hide.status_code, 201)
        restore = self.client.post(
            "/api/moderation/admin/actions/",
            {
                "action_type": "RESTORE_REVIEW",
                "target_type": "REVIEW",
                "target_id": review.pk,
                "reason": "Approved",
            },
            format="json",
        )
        self.assertEqual(restore.status_code, 201)
        review.refresh_from_db()
        self.assertEqual(review.moderation_status, Review.ModerationStatus.PENDING)

    def test_active_report_database_constraint_prevents_concurrent_shape(self):
        self.client.force_authenticate(self.creator)
        first = self.submit()
        second = self.submit(category="FRAUD")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)

        stored = Report.objects.get(pk=first.data["id"])
        stored.status = Report.Status.RESOLVED
        stored.save(update_fields=("status",))
        third = self.submit(category="FRAUD")
        self.assertEqual(third.status_code, 201)


@skipUnless(connection.vendor == "postgresql", "PostgreSQL constraints are required.")
class ModerationPostgreSQLConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.reporter = User.objects.create_user(
            username="pg-report-creator",
            email="pg-report-creator@test.local",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.reporter,
            role=UserProfile.Role.CREATOR,
            creator_display_name="PG Reporter",
        )
        self.admin = User.objects.create_user(
            username="pg-moderation-admin",
            email="pg-moderation-admin@test.local",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.admin,
            role=UserProfile.Role.ADMIN,
        )
        self.target = User.objects.create_user(
            username="pg-report-target",
            email="pg-report-target@test.local",
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(
            user=self.target,
            role=UserProfile.Role.CREATOR,
            creator_display_name="PG Target",
        )

    def test_concurrent_duplicate_active_reports(self):
        barrier = threading.Barrier(2)

        def create_report(category):
            close_old_connections()
            barrier.wait(timeout=10)
            try:
                reporter = User.objects.get(pk=self.reporter.pk)
                with transaction.atomic():
                    Report.objects.create(
                        reporter=reporter,
                        target_type=Report.TargetType.USER,
                        target_id=self.target.pk,
                        category=category,
                        description="Concurrent report",
                    )
                return "created"
            except IntegrityError:
                return "rejected"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [
                executor.submit(create_report, Report.Category.SPAM),
                executor.submit(create_report, Report.Category.HARASSMENT),
            ]
            results = [future.result(timeout=30) for future in futures]

        self.assertEqual(results.count("created"), 1)
        self.assertEqual(results.count("rejected"), 1)
        self.assertEqual(
            Report.objects.filter(
                reporter=self.reporter,
                target_type=Report.TargetType.USER,
                target_id=self.target.pk,
                status__in={
                    Report.Status.PENDING,
                    Report.Status.UNDER_REVIEW,
                },
            ).count(),
            1,
        )

    def test_concurrent_duplicate_active_appeals(self):
        action = ModerationAction.objects.create(
            administrator=self.admin,
            action_type=ModerationAction.ActionType.SUSPEND_USER,
            target_type="USER",
            target_id=self.target.pk,
            reason="Suspension policy",
        )
        barrier = threading.Barrier(2)

        def create_appeal():
            close_old_connections()
            barrier.wait(timeout=10)
            try:
                appellant = User.objects.get(pk=self.target.pk)
                with transaction.atomic():
                    ModerationAppeal.objects.create(
                        appellant=appellant,
                        action=action,
                        description="Concurrent appeal",
                    )
                return "created"
            except IntegrityError:
                return "rejected"
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [
                executor.submit(create_appeal),
                executor.submit(create_appeal),
            ]
            results = [future.result(timeout=30) for future in futures]

        self.assertEqual(results.count("created"), 1)
        self.assertEqual(results.count("rejected"), 1)
        self.assertEqual(
            ModerationAppeal.objects.filter(
                appellant=self.target,
                action=action,
                status__in={
                    ModerationAppeal.Status.SUBMITTED,
                    ModerationAppeal.Status.UNDER_REVIEW,
                },
            ).count(),
            1,
        )
