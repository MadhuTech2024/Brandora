from django.urls import path

from .views import (
    AdminAppealDecideView,
    AdminAppealListView,
    AdminAuditLogView,
    AdminModerationActionView,
    AdminOverviewView,
    AdminReportAssignView,
    AdminReportDetailView,
    AdminReportDismissView,
    AdminReportListView,
    AdminReportResolveView,
    AppealMineView,
    AppealSubmitView,
    ReportMineView,
    ReportSubmitView,
)

urlpatterns = [
    path("reports/", ReportSubmitView.as_view()),
    path("reports/mine/", ReportMineView.as_view()),
    path("appeals/", AppealSubmitView.as_view()),
    path("appeals/mine/", AppealMineView.as_view()),
    path("admin/overview/", AdminOverviewView.as_view()),
    path("admin/reports/", AdminReportListView.as_view()),
    path("admin/reports/<int:report_id>/", AdminReportDetailView.as_view()),
    path("admin/reports/<int:report_id>/assign/", AdminReportAssignView.as_view()),
    path("admin/reports/<int:report_id>/resolve/", AdminReportResolveView.as_view()),
    path("admin/reports/<int:report_id>/dismiss/", AdminReportDismissView.as_view()),
    path("admin/actions/", AdminModerationActionView.as_view()),
    path("admin/audit-logs/", AdminAuditLogView.as_view()),
    path("admin/appeals/", AdminAppealListView.as_view()),
    path("admin/appeals/<int:appeal_id>/decide/", AdminAppealDecideView.as_view()),
]
