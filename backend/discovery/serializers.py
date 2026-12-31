from rest_framework import serializers

from accounts.models import UserProfile
from collaborations.models import PortfolioItem


class CreatorDiscoverySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    display_name = serializers.SerializerMethodField()
    profile_image = serializers.SerializerMethodField()
    biography = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    niche = serializers.SerializerMethodField()
    skills = serializers.SerializerMethodField()
    languages = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    platforms = serializers.SerializerMethodField()
    audience_size = serializers.SerializerMethodField()
    starting_price = serializers.SerializerMethodField()
    portfolio_preview = serializers.SerializerMethodField()
    connection_status = serializers.SerializerMethodField()

    def get_profile(self, obj):
        return getattr(obj, "profile", None)

    def get_display_name(self, obj):
        profile = self.get_profile(obj)
        return profile.creator_display_name if profile else ""

    def get_profile_image(self, obj):
        profile = self.get_profile(obj)
        return profile.image_url if profile else ""

    def get_biography(self, obj):
        profile = self.get_profile(obj)
        return profile.bio if profile else ""

    def get_category(self, obj):
        profile = self.get_profile(obj)
        categories = profile.categories if profile else []
        return categories[0] if categories else ""

    def get_niche(self, obj):
        profile = self.get_profile(obj)
        return profile.niche if profile else ""

    def get_skills(self, obj):
        profile = self.get_profile(obj)
        if profile and profile.skills:
            return profile.skills
        return profile.categories if profile else []

    def get_languages(self, obj):
        profile = self.get_profile(obj)
        return profile.languages if profile else []

    def get_location(self, obj):
        profile = self.get_profile(obj)
        return profile.location if profile else ""

    def get_platforms(self, obj):
        profile = self.get_profile(obj)
        return profile.platforms if profile else []

    def get_audience_size(self, obj):
        profile = self.get_profile(obj)
        return profile.audience_size if profile else 0

    def get_starting_price(self, obj):
        profile = self.get_profile(obj)
        return str(profile.starting_price) if profile else "0.00"

    def get_portfolio_preview(self, obj):
        items = getattr(obj, "public_portfolio_items", [])[:3]
        return [
            {
                "id": item.pk,
                "title": item.title,
                "category": item.category,
                "platform": item.platform,
                "image_url": item.image_url,
            }
            for item in items
        ]

    def get_connection_status(self, obj):
        return self.context.get("connection_statuses", {}).get(
            obj.pk,
            {"status": None, "connected": False, "direction": None},
        )


class OrganizationDiscoverySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.SerializerMethodField()
    logo = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    industry = serializers.SerializerMethodField()
    categories = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    website = serializers.SerializerMethodField()
    published_campaign_count = serializers.SerializerMethodField()
    connection_status = serializers.SerializerMethodField()

    def get_profile(self, obj):
        return getattr(obj, "advertiser_profile", None)

    def get_name(self, obj):
        profile = self.get_profile(obj)
        return profile.business_name if profile else obj.profile.organization_name

    def get_logo(self, obj):
        profile = self.get_profile(obj)
        return profile.logo_url if profile else ""

    def get_description(self, obj):
        profile = self.get_profile(obj)
        return profile.description if profile else ""

    def get_industry(self, obj):
        profile = self.get_profile(obj)
        return profile.industry if profile else ""

    def get_categories(self, obj):
        profile = self.get_profile(obj)
        return profile.categories if profile else []

    def get_location(self, obj):
        profile = self.get_profile(obj)
        return profile.location if profile else ""

    def get_website(self, obj):
        profile = self.get_profile(obj)
        return profile.website if profile else ""

    def get_published_campaign_count(self, obj):
        return getattr(obj, "published_campaign_count", 0)

    def get_connection_status(self, obj):
        return self.context.get("connection_statuses", {}).get(
            obj.pk,
            {"status": None, "connected": False, "direction": None},
        )
