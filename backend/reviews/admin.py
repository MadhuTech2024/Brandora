from django.contrib import admin

from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "collaboration",
        "reviewer",
        "reviewee",
        "rating",
        "moderation_status",
        "created_at",
    )
    list_filter = ("moderation_status", "reviewer_role", "rating")
    search_fields = (
        "reviewer__email",
        "reviewee__email",
        "feedback",
    )
    readonly_fields = (
        "collaboration",
        "reviewer",
        "reviewee",
        "reviewer_role",
        "rating",
        "feedback",
        "moderation_status",
        "created_at",
        "updated_at",
    )
