from rest_framework import serializers

from .models import ApplicationNotification


class ApplicationNotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApplicationNotification
        fields = (
            "id",
            "event_type",
            "title",
            "description",
            "related_entity_type",
            "related_entity_id",
            "read_at",
            "created_at",
        )
        read_only_fields = fields
