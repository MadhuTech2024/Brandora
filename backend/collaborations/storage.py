from django.conf import settings
from django.core.files.storage import FileSystemStorage


def private_media_storage():
    return FileSystemStorage(
        location=settings.PRIVATE_MEDIA_ROOT,
        base_url=None,
    )
