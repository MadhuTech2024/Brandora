from django.contrib import admin

from .models import CollaborationRequest, Deliverable, PortfolioItem, SavedCreator


@admin.register(SavedCreator)
class SavedCreatorAdmin(admin.ModelAdmin):
    list_display = ("advertiser", "creator", "created_at")


@admin.register(CollaborationRequest)
class CollaborationRequestAdmin(admin.ModelAdmin):
    list_display = ("campaign", "advertiser", "creator", "status", "created_at")
    list_filter = ("status",)


@admin.register(Deliverable)
class DeliverableAdmin(admin.ModelAdmin):
    list_display = ("title", "collaboration", "status", "submitted_at")
    list_filter = ("status",)


@admin.register(PortfolioItem)
class PortfolioItemAdmin(admin.ModelAdmin):
    list_display = ("title", "creator", "category", "platform", "created_at")
    search_fields = ("title", "creator__email", "category")
