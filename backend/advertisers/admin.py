from django.contrib import admin

from .models import AdvertiserProfile


@admin.register(AdvertiserProfile)
class AdvertiserProfileAdmin(admin.ModelAdmin):
    list_display = ("business_name", "user", "industry", "location")
    search_fields = ("business_name", "user__email", "industry")
