from .models import ApplicationNotification


def create_notification(
    *,
    recipient_id,
    actor,
    event_type,
    event_key,
    title,
    description,
    related_entity_type,
    related_entity_id,
    application=None,
):
    notification, _ = ApplicationNotification.objects.get_or_create(
        event_key=event_key,
        defaults={
            "recipient_id": recipient_id,
            "actor": actor,
            "application": application,
            "event_type": event_type,
            "title": title,
            "description": description,
            "related_entity_type": related_entity_type,
            "related_entity_id": related_entity_id,
        },
    )
    return notification
