from datetime import timedelta
from decimal import Decimal
from collections import OrderedDict

from django.db.models import Count, Sum, Avg
from django.db.models.functions import TruncMonth
from django.utils import timezone
from django.contrib.auth.models import User

from accounts.models import UserProfile
from campaigns.models import Campaign, CampaignApplication
from collaborations.models import CollaborationRequest
from payments.models import CreatorEarning, Payout, PaymentTransaction, Refund
from reviews.models import Review


ZERO = Decimal("0")


def parse_date_range(request):
    period = request.query_params.get("period")
    start = request.query_params.get("start_date")
    end = request.query_params.get("end_date")
    now = timezone.now()

    if period:
        period_days = {"7d": 7, "30d": 30, "90d": 90}
        if period == "12m":
            start_date = now - timedelta(days=365)
        elif period in period_days:
            start_date = now - timedelta(days=period_days[period])
        else:
            raise ValueError("Choose period 7d, 30d, 90d, or 12m.")
        return start_date, now

    if not start and not end:
        return None, None
    if not start or not end:
        raise ValueError("start_date and end_date must be supplied together.")
    try:
        from django.utils.dateparse import parse_datetime
        start_date = parse_datetime(start + "T00:00:00+00:00")
        end_date = parse_datetime(end + "T23:59:59+00:00")
    except (TypeError, ValueError) as exc:
        raise ValueError("Use ISO date values in YYYY-MM-DD format.") from exc
    if not start_date or not end_date or start_date > end_date:
        raise ValueError("Use a valid start_date and end_date range.")
    if (end_date - start_date).days > 366:
        raise ValueError("The date range cannot exceed 366 days.")
    return start_date, end_date


def apply_created_range(queryset, field, start, end):
    if start:
        queryset = queryset.filter(**{f"{field}__gte": start})
    if end:
        queryset = queryset.filter(**{f"{field}__lte": end})
    return queryset


def money_map(queryset, amount_field):
    rows = queryset.values("currency").annotate(
        total=Sum(amount_field),
    ).order_by("currency")
    return {
        row["currency"]: (
            str((row["total"] or ZERO).quantize(Decimal("0.01")))
        )
        for row in rows
    }


def monthly_totals(queryset, date_field, amount_field=None):
    if amount_field:
        rows = queryset.annotate(month=TruncMonth(date_field)).values(
            "month",
            "currency",
        ).annotate(total=Sum(amount_field)).order_by("month", "currency")
        return [
            {
                "month": row["month"].date().isoformat() if row["month"] else None,
                "currency": row["currency"],
                "total": str((row["total"] or ZERO).quantize(Decimal("0.01"))),
            }
            for row in rows
        ]
    rows = queryset.annotate(month=TruncMonth(date_field)).values(
        "month",
    ).annotate(total=Count("pk")).order_by("month")
    return [
        {
            "month": row["month"].date().isoformat() if row["month"] else None,
            "total": row["total"],
        }
        for row in rows
    ]


def creator_overview(user, start=None, end=None):
    collaborations = apply_created_range(
        CollaborationRequest.objects.filter(creator=user),
        "created_at",
        start,
        end,
    )
    applications = apply_created_range(
        CampaignApplication.objects.filter(creator=user),
        "created_at",
        start,
        end,
    )
    earnings = apply_created_range(
        CreatorEarning.objects.filter(creator=user),
        "created_at",
        start,
        end,
    )
    payouts = apply_created_range(
        Payout.objects.filter(creator=user),
        "requested_at",
        start,
        end,
    )
    published_reviews = apply_created_range(
        Review.objects.filter(
            reviewee=user,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        ),
        "created_at",
        start,
        end,
    )
    active_statuses = {
        CollaborationRequest.Status.ACCEPTED,
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REVISION_REQUESTED,
    }
    return {
        "total_collaborations": collaborations.count(),
        "active_collaborations": collaborations.filter(status__in=active_statuses).count(),
        "completed_collaborations": collaborations.filter(
            status=CollaborationRequest.Status.COMPLETED,
        ).count(),
        "pending_applications": applications.filter(
            status=CampaignApplication.Status.PENDING,
        ).count(),
        "accepted_applications": applications.filter(
            status=CampaignApplication.Status.ACCEPTED,
        ).count(),
        "rejected_applications": applications.filter(
            status=CampaignApplication.Status.REJECTED,
        ).count(),
        "withdrawn_applications": applications.filter(
            status=CampaignApplication.Status.WITHDRAWN,
        ).count(),
        "earnings": {
            "confirmed_by_currency": money_map(
                earnings.exclude(status=CreatorEarning.Status.PENDING),
                "net_amount",
            ),
            "available_by_currency": money_map(
                earnings.filter(status=CreatorEarning.Status.AVAILABLE),
                "net_amount",
            ),
            "pending_by_currency": money_map(
                earnings.filter(status=CreatorEarning.Status.PENDING),
                "net_amount",
            ),
        },
        "completed_payouts": money_map(
            payouts.filter(status=Payout.Status.PAID),
            "amount",
        ),
        "average_review_rating": (
            str(published_reviews.aggregate(value=Avg("rating"))["value"])
            if published_reviews.aggregate(value=Avg("rating"))["value"] is not None
            else None
        ),
        "received_review_count": published_reviews.count(),
    }


def creator_collaborations(user, start=None, end=None):
    queryset = apply_created_range(
        CollaborationRequest.objects.filter(creator=user).select_related(
            "campaign",
        ),
        "created_at",
        start,
        end,
    )
    status_counts = queryset.values("status").annotate(
        count=Count("pk"),
    ).order_by("status")
    recent = [
        {
            "id": item.pk,
            "campaign": item.campaign.title,
            "status": item.status,
            "created_at": item.created_at,
            "updated_at": item.updated_at,
        }
        for item in queryset.order_by("-updated_at")[:10]
    ]
    categories = queryset.values(
        "campaign__category",
    ).annotate(count=Count("pk")).order_by("-count")
    return {
        "status_distribution": {
            row["status"]: row["count"] for row in status_counts
        },
        "over_time": monthly_totals(queryset, "created_at"),
        "recent_activity": recent,
        "campaign_categories": [
            {
                "category": row["campaign__category"] or "Uncategorized",
                "count": row["count"],
            }
            for row in categories
        ],
    }


def published_review_metrics(user, start=None, end=None):
    queryset = apply_created_range(
        Review.objects.filter(
            reviewee=user,
            moderation_status=Review.ModerationStatus.PUBLISHED,
        ).select_related("reviewer", "reviewer__profile", "reviewer__advertiser_profile"),
        "created_at",
        start,
        end,
    )
    aggregate = queryset.aggregate(
        average=Avg("rating"),
        count=Count("pk"),
    )
    distribution = {
        str(rating): queryset.filter(rating=rating).count()
        for rating in range(1, 6)
    }
    dimensions = {}
    for name in (
        "communication",
        "creativity",
        "content_quality",
        "reliability",
        "professionalism",
        "payment_experience",
        "brief_clarity",
    ):
        average = queryset.exclude(**{f"{name}__isnull": True}).aggregate(
            average=Avg(name)
        )["average"]
        if average is not None:
            dimensions[name] = round(float(average), 2)
    recent_reviews = [
        {
            "id": item.pk,
            "rating": item.rating,
            "feedback": item.feedback,
            "created_at": item.created_at,
        }
        for item in queryset[:10]
    ]
    return {
        "average_rating": (
            str(aggregate["average"]) if aggregate["average"] is not None else None
        ),
        "total_reviews": aggregate["count"],
        "rating_distribution": distribution,
        "dimensions": dimensions,
        "recent_reviews": recent_reviews,
        "recent_feedback": [
            {
                "id": item.pk,
                "rating": item.rating,
                "feedback": item.feedback,
                "created_at": item.created_at,
            }
            for item in queryset.exclude(feedback="")[:5]
        ],
    }


def creator_reviews(user, start=None, end=None):
    return published_review_metrics(user, start, end)


def creator_earnings(user, start=None, end=None):
    earnings = apply_created_range(
        CreatorEarning.objects.filter(creator=user),
        "created_at",
        start,
        end,
    )
    payouts = apply_created_range(
        Payout.objects.filter(creator=user),
        "requested_at",
        start,
        end,
    )
    return {
        "confirmed_by_currency": money_map(
            earnings.exclude(status=CreatorEarning.Status.PENDING),
            "net_amount",
        ),
        "available_by_currency": money_map(
            earnings.filter(status=CreatorEarning.Status.AVAILABLE),
            "net_amount",
        ),
        "pending_by_currency": money_map(
            earnings.filter(status=CreatorEarning.Status.PENDING),
            "net_amount",
        ),
        "monthly_earnings": monthly_totals(
            earnings.exclude(status=CreatorEarning.Status.PENDING),
            "created_at",
            "net_amount",
        ),
        "payout_history": [
            {
                "id": item.pk,
                "amount": str(item.amount),
                "currency": item.currency,
                "status": item.status,
                "requested_at": item.requested_at,
                "completed_at": item.completed_at,
            }
            for item in payouts
        ],
    }


def organization_overview(user, start=None, end=None):
    campaigns = apply_created_range(
        Campaign.objects.filter(advertiser=user),
        "created_at",
        start,
        end,
    )
    applications = apply_created_range(
        CampaignApplication.objects.filter(campaign__advertiser=user),
        "created_at",
        start,
        end,
    )
    collaborations = apply_created_range(
        CollaborationRequest.objects.filter(advertiser=user),
        "created_at",
        start,
        end,
    )
    active_statuses = {
        CollaborationRequest.Status.ACCEPTED,
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REVISION_REQUESTED,
    }
    total_applications = applications.count()
    accepted_applications = applications.filter(
        status=CampaignApplication.Status.ACCEPTED,
    ).count()
    return {
        "campaigns": {
            "total": campaigns.count(),
            "published": campaigns.filter(status=Campaign.Status.PUBLISHED).count(),
            "draft": campaigns.filter(status=Campaign.Status.DRAFT).count(),
            "completed": campaigns.filter(status=Campaign.Status.COMPLETED).count(),
            "cancelled": campaigns.filter(status=Campaign.Status.CANCELLED).count(),
            "active": campaigns.filter(
                status__in={
                    Campaign.Status.PUBLISHED,
                    Campaign.Status.IN_PROGRESS,
                },
            ).count(),
        },
        "applications": {
            "total": total_applications,
            "pending": applications.filter(status=CampaignApplication.Status.PENDING).count(),
            "accepted": accepted_applications,
            "rejected": applications.filter(status=CampaignApplication.Status.REJECTED).count(),
            "withdrawn": applications.filter(status=CampaignApplication.Status.WITHDRAWN).count(),
            "conversion_rate": (
                round((accepted_applications / total_applications) * 100, 2)
                if total_applications
                else 0
            ),
        },
        "collaborations": {
            "active": collaborations.filter(status__in=active_statuses).count(),
            "completed": collaborations.filter(status=CollaborationRequest.Status.COMPLETED).count(),
            "rejected": collaborations.filter(status=CollaborationRequest.Status.REJECTED).count(),
        },
        "reviews": published_review_metrics(user, start, end),
    }


def organization_campaigns(user, start=None, end=None):
    campaigns = apply_created_range(
        Campaign.objects.filter(advertiser=user),
        "created_at",
        start,
        end,
    )
    return {
        "status_distribution": {
            row["status"]: row["count"]
            for row in campaigns.values("status").annotate(count=Count("pk"))
        },
        "over_time": monthly_totals(campaigns, "created_at"),
    }


def organization_applications(user, start=None, end=None):
    queryset = apply_created_range(
        CampaignApplication.objects.filter(campaign__advertiser=user),
        "created_at",
        start,
        end,
    )
    total = queryset.count()
    accepted = queryset.filter(status=CampaignApplication.Status.ACCEPTED).count()
    return {
        "status_distribution": {
            row["status"]: row["count"]
            for row in queryset.values("status").annotate(count=Count("pk"))
        },
        "over_time": monthly_totals(queryset, "created_at"),
        "total": total,
        "accepted": accepted,
        "conversion_rate": round((accepted / total) * 100, 2) if total else 0,
    }


def organization_spending(user, start=None, end=None):
    successful = apply_created_range(
        PaymentTransaction.objects.filter(payer=user),
        "paid_at",
        start,
        end,
    ).filter(status=PaymentTransaction.Status.SUCCEEDED)
    all_transactions = apply_created_range(
        PaymentTransaction.objects.filter(payer=user),
        "created_at",
        start,
        end,
    )
    refunds = apply_created_range(
        Refund.objects.filter(
            original_transaction__payer=user,
            status=Refund.Status.SUCCEEDED,
        ),
        "completed_at",
        start,
        end,
    )
    return {
        "successful_spending_by_currency": money_map(successful, "gross_amount"),
        "pending_payments_by_currency": money_map(
            all_transactions.filter(status__in={
                PaymentTransaction.Status.CREATED,
                PaymentTransaction.Status.PENDING,
                PaymentTransaction.Status.PROCESSING,
            }),
            "gross_amount",
        ),
        "failed_payments_by_currency": money_map(
            all_transactions.filter(status=PaymentTransaction.Status.FAILED),
            "gross_amount",
        ),
        "refunds_by_currency": money_map(refunds, "amount"),
        "monthly_spending": monthly_totals(
            successful,
            "paid_at",
            "gross_amount",
        ),
    }


def campaign_analytics(campaign):
    applications = CampaignApplication.objects.filter(campaign=campaign)
    collaborations = CollaborationRequest.objects.filter(campaign=campaign)
    transactions = PaymentTransaction.objects.filter(
        agreement__collaboration__campaign=campaign,
    )
    successful = transactions.filter(status=PaymentTransaction.Status.SUCCEEDED)
    refunds = Refund.objects.filter(
        original_transaction__agreement__collaboration__campaign=campaign,
        status=Refund.Status.SUCCEEDED,
    )
    active_statuses = {
        CollaborationRequest.Status.ACCEPTED,
        CollaborationRequest.Status.IN_PROGRESS,
        CollaborationRequest.Status.SUBMITTED,
        CollaborationRequest.Status.REVISION_REQUESTED,
    }
    total_applications = applications.count()
    accepted_applications = applications.filter(
        status=CampaignApplication.Status.ACCEPTED,
    ).count()
    return {
        "campaign": {
            "id": campaign.pk,
            "title": campaign.title,
            "status": campaign.status,
            "category": campaign.category,
            "budget": str(campaign.budget),
        },
        "applications": {
            "total": total_applications,
            "status_distribution": {
                row["status"]: row["count"]
                for row in applications.values("status").annotate(count=Count("pk"))
            },
            "conversion_rate": (
                round((accepted_applications / total_applications) * 100, 2)
                if total_applications
                else 0
            ),
            "over_time": monthly_totals(applications, "created_at"),
        },
        "collaborations": {
            "active": collaborations.filter(status__in=active_statuses).count(),
            "completed": collaborations.filter(status=CollaborationRequest.Status.COMPLETED).count(),
            "rejected": collaborations.filter(status=CollaborationRequest.Status.REJECTED).count(),
            "status_distribution": {
                row["status"]: row["count"]
                for row in collaborations.values("status").annotate(count=Count("pk"))
            },
        },
        "payments": {
            "successful_by_currency": money_map(successful, "gross_amount"),
            "refunds_by_currency": money_map(refunds, "amount"),
        },
    }


def admin_overview(start=None, end=None):
    creators = apply_created_range(
        User.objects.filter(profile__role=UserProfile.Role.CREATOR),
        "date_joined",
        start,
        end,
    )
    organizations = apply_created_range(
        User.objects.filter(profile__role=UserProfile.Role.ADVERTISER),
        "date_joined",
        start,
        end,
    )
    campaigns = apply_created_range(
        Campaign.objects.all(),
        "created_at",
        start,
        end,
    )
    collaborations = apply_created_range(
        CollaborationRequest.objects.all(),
        "created_at",
        start,
        end,
    )
    applications = apply_created_range(
        CampaignApplication.objects.all(),
        "created_at",
        start,
        end,
    )
    transactions = apply_created_range(
        PaymentTransaction.objects.all(),
        "created_at",
        start,
        end,
    )
    published_reviews = apply_created_range(
        Review.objects.filter(moderation_status=Review.ModerationStatus.PUBLISHED),
        "created_at",
        start,
        end,
    )
    return {
        "registered_creators": creators.count(),
        "registered_organizations": organizations.count(),
        "campaign_totals": {
            "total": campaigns.count(),
            "published": campaigns.filter(status=Campaign.Status.PUBLISHED).count(),
            "draft": campaigns.filter(status=Campaign.Status.DRAFT).count(),
            "completed": campaigns.filter(status=Campaign.Status.COMPLETED).count(),
            "cancelled": campaigns.filter(status=Campaign.Status.CANCELLED).count(),
        },
        "collaboration_totals": {
            "total": collaborations.count(),
            "completed": collaborations.filter(
                status=CollaborationRequest.Status.COMPLETED,
            ).count(),
        },
        "application_totals": {
            "total": applications.count(),
            "pending": applications.filter(status=CampaignApplication.Status.PENDING).count(),
            "accepted": applications.filter(status=CampaignApplication.Status.ACCEPTED).count(),
        },
        "platform_activity": {
            "campaigns_over_time": monthly_totals(campaigns, "created_at"),
            "applications_over_time": monthly_totals(applications, "created_at"),
            "collaborations_over_time": monthly_totals(collaborations, "created_at"),
        },
        "payments": {
            "transactions_by_currency": {
                row["currency"]: row["count"]
                for row in transactions.values("currency").annotate(count=Count("pk"))
            },
            "successful_by_currency": money_map(
                transactions.filter(status=PaymentTransaction.Status.SUCCEEDED),
                "gross_amount",
            ),
        },
        "reviews": {
            "published": published_reviews.count(),
            "hidden": apply_created_range(
                Review.objects.filter(moderation_status=Review.ModerationStatus.HIDDEN),
                "created_at",
                start,
                end,
            ).count(),
            "pending": apply_created_range(
                Review.objects.filter(moderation_status=Review.ModerationStatus.PENDING),
                "created_at",
                start,
                end,
            ).count(),
        },
    }
