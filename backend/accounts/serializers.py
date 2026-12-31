from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from .models import UserProfile


class UserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source="profile.role", read_only=True)
    organization_name = serializers.CharField(
        source="profile.organization_name",
        read_only=True,
    )
    creator_display_name = serializers.CharField(
        source="profile.creator_display_name",
        read_only=True,
    )
    bio = serializers.CharField(source="profile.bio", read_only=True)
    location = serializers.CharField(source="profile.location", read_only=True)
    categories = serializers.JSONField(source="profile.categories", read_only=True)
    platforms = serializers.JSONField(source="profile.platforms", read_only=True)
    audience_size = serializers.IntegerField(
        source="profile.audience_size",
        read_only=True,
    )
    starting_price = serializers.DecimalField(
        source="profile.starting_price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    image_url = serializers.URLField(source="profile.image_url", read_only=True)
    preferred_language = serializers.CharField(
        source="profile.preferred_language",
        read_only=True,
    )
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "full_name",
            "role",
            "organization_name",
            "creator_display_name",
            "bio",
            "location",
            "categories",
            "platforms",
            "audience_size",
            "starting_price",
            "image_url",
            "preferred_language",
        )

    def get_full_name(self, obj):
        return " ".join(part for part in (obj.first_name, obj.last_name) if part)


class RegistrationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    role = serializers.ChoiceField(
        choices=[
            UserProfile.Role.ADVERTISER,
            UserProfile.Role.CREATOR,
        ]
    )
    organization_name = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
        default="",
    )
    creator_display_name = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
        default="",
    )

    def validate_full_name(self, value):
        if len(value.split()) < 2:
            raise serializers.ValidationError("Enter your first and last name.")
        return value.strip()

    def validate_email(self, value):
        normalized = value.lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["role"] == UserProfile.Role.ADVERTISER and not attrs["organization_name"].strip():
            raise serializers.ValidationError(
                {"organization_name": "Enter your organization or brand name."}
            )
        if attrs["role"] == UserProfile.Role.CREATOR and not attrs["creator_display_name"].strip():
            raise serializers.ValidationError(
                {"creator_display_name": "Enter your creator display name."}
            )
        return attrs

    def create(self, validated_data):
        full_name = validated_data.pop("full_name")
        first_name, *remaining_names = full_name.split()
        email = validated_data.pop("email")
        password = validated_data.pop("password")
        role = validated_data.pop("role")
        with transaction.atomic():
            user = User.objects.create_user(
                username=email,
                email=email,
                password=password,
                first_name=first_name,
                last_name=" ".join(remaining_names),
            )
            UserProfile.objects.create(
                user=user,
                role=role,
                **validated_data,
            )
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        return value.lower()


class CreatorProfileSerializer(serializers.ModelSerializer):
    creator_display_name = serializers.CharField(
        source="profile.creator_display_name",
        max_length=150,
    )
    bio = serializers.CharField(source="profile.bio", allow_blank=True)
    location = serializers.CharField(
        source="profile.location",
        max_length=150,
        allow_blank=True,
    )
    categories = serializers.JSONField(source="profile.categories")
    platforms = serializers.JSONField(source="profile.platforms")
    audience_size = serializers.IntegerField(
        source="profile.audience_size",
        min_value=0,
    )
    starting_price = serializers.DecimalField(
        source="profile.starting_price",
        max_digits=10,
        decimal_places=2,
        min_value=0,
    )
    image_url = serializers.URLField(
        source="profile.image_url",
        allow_blank=True,
    )
    visibility = serializers.ChoiceField(
        source="profile.visibility",
        choices=UserProfile.Visibility.choices,
    )
    niche = serializers.CharField(
        source="profile.niche",
        max_length=150,
        allow_blank=True,
        required=False,
    )
    skills = serializers.JSONField(source="profile.skills", required=False)
    languages = serializers.JSONField(source="profile.languages", required=False)
    preferred_language = serializers.ChoiceField(
        source="profile.preferred_language",
        choices=["en", "te", "hi", "ta", "kn"],
        required=False,
    )
    profile_image = serializers.FileField(
        source="profile.profile_image",
        required=False,
        allow_null=True,
    )
    profile_image_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "creator_display_name",
            "bio",
            "location",
            "categories",
            "platforms",
            "audience_size",
            "starting_price",
            "image_url",
            "visibility",
            "niche",
            "skills",
            "languages",
            "preferred_language",
            "profile_image",
            "profile_image_url",
        )

    def get_profile_image_url(self, obj):
        if not obj.profile.profile_image:
            return ""
        request = self.context.get("request")
        path = "/api/auth/creator/profile/image/"
        return request.build_absolute_uri(path) if request else path

    def validate_profile_image(self, value):
        from config.media_validation import validate_image_upload

        validate_image_upload(value)
        return value

    def validate_categories(self, value):
        if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
            raise serializers.ValidationError("Categories must be a list of strings.")
        return value

    def validate_platforms(self, value):
        if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
            raise serializers.ValidationError("Platforms must be a list of strings.")
        return value

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("profile", {})
        profile = instance.profile
        for field, value in profile_data.items():
            setattr(profile, field, value)
        profile.save()
        return instance
