from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Barrier
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import close_old_connections, connection
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from accounts.models import UserProfile
from campaigns.models import Campaign
from collaborations.models import CollaborationRequest
from notifications.models import ApplicationNotification

from .models import Review


@skipUnless(connection.vendor == "postgresql", "Requires PostgreSQL transaction locking.")
class ReviewPostgreSQLConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.creator = self.make_user("creator@reviews.test", UserProfile.Role.CREATOR)
        self.advertiser = self.make_user("advertiser@reviews.test", UserProfile.Role.ADVERTISER)
        self.campaign = Campaign.objects.create(
            advertiser=self.advertiser,
            title="Concurrency campaign",
            description="Description",
            objective="Awareness",
            category="Technology",
            target_audience="Creators",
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

    def make_user(self, email, role):
        user = User.objects.create_user(
            username=email,
            email=email,
            password="Synthetic-Test-Password-1!",
        )
        UserProfile.objects.create(user=user, role=role)
        return user

    def submit_concurrently(self, users):
        barrier = Barrier(len(users))

        def submit(user):
            close_old_connections()
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_backend_pid()")
                    backend_pid = cursor.fetchone()[0]
                client = APIClient()
                client.force_authenticate(user=user)
                barrier.wait(timeout=10)
                response = client.post(
                    "/api/reviews/",
                    {
                        "collaboration": self.collaboration.pk,
                        "rating": 5,
                        "feedback": "Completed collaboration.",
                    },
                    format="json",
                )
                return response.status_code, backend_pid
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=len(users)) as executor:
            futures = [executor.submit(submit, user) for user in users]
            return [future.result(timeout=20) for future in futures]

    def test_simultaneous_duplicate_submission_is_serialized_by_postgres(self):
        results = self.submit_concurrently((self.creator, self.creator))
        self.assertEqual(sorted(status for status, _ in results), [201, 400])
        self.assertEqual(len({pid for _, pid in results}), 2)
        self.assertEqual(
            Review.objects.filter(
                collaboration=self.collaboration,
                reviewer=self.creator,
            ).count(),
            1,
        )

    def test_opposite_sides_submit_concurrently_and_publish_once(self):
        results = self.submit_concurrently((self.creator, self.advertiser))
        self.assertEqual([status for status, _ in results], [201, 201])
        self.assertEqual(len({pid for _, pid in results}), 2)
        self.assertEqual(
            Review.objects.filter(
                collaboration=self.collaboration,
                moderation_status=Review.ModerationStatus.PUBLISHED,
            ).count(),
            2,
        )
        self.assertEqual(
            ApplicationNotification.objects.filter(
                event_type=ApplicationNotification.EventType.REVIEW_PUBLISHED,
            ).count(),
            2,
        )
