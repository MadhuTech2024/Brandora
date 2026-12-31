from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ApplicationNotification
from .serializers import ApplicationNotificationSerializer


class NotificationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "limit"
    max_page_size = 100

    def paginate_queryset(self, queryset, request, view=None):
        limit = request.query_params.get("limit")
        if limit is not None:
            try:
                parsed_limit = int(limit)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    {"limit": "Enter a whole number from 1 to 100."}
                ) from exc
            if not 1 <= parsed_limit <= self.max_page_size:
                raise ValidationError(
                    {"limit": "Enter a whole number from 1 to 100."}
                )

        page = request.query_params.get("page")
        if page is not None:
            try:
                parsed_page = int(page)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    {"page": "Enter a whole number greater than zero."}
                ) from exc
            if parsed_page < 1:
                raise ValidationError(
                    {"page": "Enter a whole number greater than zero."}
                )
        return super().paginate_queryset(queryset, request, view=view)


class NotificationListView(APIView):
    permission_classes = (IsAuthenticated,)
    pagination_class = NotificationPagination

    def get(self, request):
        status_filter = request.query_params.get("status", "all")
        if status_filter not in {"all", "unread"}:
            raise ValidationError({"status": "Choose 'all' or 'unread'."})

        queryset = ApplicationNotification.objects.filter(recipient=request.user)
        if status_filter == "unread":
            queryset = queryset.filter(read_at__isnull=True)

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = ApplicationNotificationSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class NotificationUnreadCountView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        unread_count = ApplicationNotification.objects.filter(
            recipient=request.user,
            read_at__isnull=True,
        ).count()
        return Response({"unread_count": unread_count})


class NotificationMarkReadView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, notification_id):
        notification = get_object_or_404(
            ApplicationNotification.objects.filter(recipient=request.user),
            pk=notification_id,
        )
        if notification.read_at is None:
            ApplicationNotification.objects.filter(
                pk=notification.pk,
                recipient=request.user,
                read_at__isnull=True,
            ).update(read_at=timezone.now())
            notification.refresh_from_db(fields=("read_at",))
        return Response(ApplicationNotificationSerializer(notification).data)


class NotificationMarkAllReadView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        updated_count = ApplicationNotification.objects.filter(
            recipient=request.user,
            read_at__isnull=True,
        ).update(read_at=timezone.now())
        return Response({"updated": updated_count})
