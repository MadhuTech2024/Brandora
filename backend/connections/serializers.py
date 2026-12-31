from django.contrib.auth.models import User
from rest_framework import serializers

from accounts.models import UserProfile
from .models import Connection


class ConnectionSerializer(serializers.ModelSerializer):
    requester_id = serializers.IntegerField(source="requester.id", read_only=True)
    recipient_id = serializers.IntegerField(source="recipient.id", read_only=True)

    class Meta:
        model = Connection
        fields = (
            "id",
            "requester_id",
            "recipient_id",
            "status",
            "created_at",
            "updated_at",
            "responded_at",
        )
        read_only_fields = fields


class ConnectionRequestSerializer(serializers.Serializer):
    user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source="recipient",
    )

    def validate_recipient(self, recipient):
        request = self.context["request"]
        requester = request.user
        requester_profile = getattr(requester, "profile", None)
        recipient_profile = getattr(recipient, "profile", None)
        if requester_profile is None or recipient_profile is None:
            raise serializers.ValidationError("Only creators and advertisers can connect.")
        if requester.pk == recipient.pk:
            raise serializers.ValidationError("Users cannot connect with themselves.")
        valid_roles = {
            (UserProfile.Role.CREATOR, UserProfile.Role.ADVERTISER),
            (UserProfile.Role.ADVERTISER, UserProfile.Role.CREATOR),
        }
        if (requester_profile.role, recipient_profile.role) not in valid_roles:
            raise serializers.ValidationError("Connections require a creator and an advertiser.")
        return recipient
