from rest_framework.routers import DefaultRouter

from .views import (
    CollaborationRequestViewSet,
    CreatorDirectoryViewSet,
    CreatorCollaborationViewSet,
    CreatorDeliverableViewSet,
    DeliverableViewSet,
    SavedCreatorViewSet,
    PortfolioItemViewSet,
)

router = DefaultRouter()
router.register("creators", CreatorDirectoryViewSet, basename="creator-directory")
router.register("saved-creators", SavedCreatorViewSet, basename="saved-creator")
router.register("requests", CollaborationRequestViewSet, basename="collaboration-request")
router.register("deliverables", DeliverableViewSet, basename="deliverable")
router.register("creator/requests", CreatorCollaborationViewSet, basename="creator-request")
router.register("creator/deliverables", CreatorDeliverableViewSet, basename="creator-deliverable")
router.register("creator/portfolio", PortfolioItemViewSet, basename="creator-portfolio")

urlpatterns = router.urls
