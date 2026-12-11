from rest_framework import serializers

from .models import AdvertiserProfile


class AdvertiserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdvertiserProfile
        fields = (
            "business_name",
            "contact_name",
            "business_email",
            "website",
            "industry",
            "description",
            "location",
            "logo_url",
        )
