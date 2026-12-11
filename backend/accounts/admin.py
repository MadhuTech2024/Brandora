from django.contrib import admin

from .models import UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "organization_name", "creator_display_name")
    list_filter = ("role",)
    search_fields = ("user__email", "organization_name", "creator_display_name")
