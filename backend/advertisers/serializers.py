from rest_framework import serializers

from .models import AdvertiserProfile


class AdvertiserProfileSerializer(serializers.ModelSerializer):
    logo_file = serializers.FileField(required=False, allow_null=True)
    logo_file_url = serializers.SerializerMethodField()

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
            "visibility",
            "categories",
            "preferred_language",
            "logo_file",
            "logo_file_url",
        )

    def get_logo_file_url(self, obj):
        if not obj.logo_file:
            return ""
        request = self.context.get("request")
        path = "/api/advertiser/profile/logo/"
        return request.build_absolute_uri(path) if request else path

    def validate_logo_file(self, value):
        from config.media_validation import validate_image_upload

        validate_image_upload(value)
        return value
