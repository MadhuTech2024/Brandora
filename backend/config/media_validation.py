import os

from rest_framework.exceptions import ValidationError


MAX_PROFILE_IMAGE_SIZE = 10 * 1024 * 1024


def validate_image_upload(uploaded_file):
    size = getattr(uploaded_file, "size", 0)
    if not size or size > MAX_PROFILE_IMAGE_SIZE:
        raise ValidationError("The image must be at least 1 byte and no more than 10 MB.")

    name = (uploaded_file.name or "").lower()
    extension = os.path.splitext(name)[1]
    client_type = (getattr(uploaded_file, "content_type", "") or "").lower()
    uploaded_file.seek(0)
    signature = uploaded_file.read(16)
    uploaded_file.seek(0)

    if extension in {".jpg", ".jpeg"}:
        if not signature.startswith(b"\xff\xd8\xff"):
            raise ValidationError("The uploaded image has an invalid file signature.")
        if client_type not in {"image/jpeg", "image/jpg"}:
            raise ValidationError("The image MIME type does not match JPEG.")
    elif extension == ".png":
        if not signature.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValidationError("The uploaded image has an invalid file signature.")
        if client_type != "image/png":
            raise ValidationError("The image MIME type does not match PNG.")
    elif extension == ".webp":
        uploaded_file.seek(0)
        header = uploaded_file.read(12)
        uploaded_file.seek(0)
        if len(header) < 12 or header[8:12] != b"WEBP":
            raise ValidationError("The uploaded image has an invalid file signature.")
        if client_type != "image/webp":
            raise ValidationError("The image MIME type does not match WebP.")
    else:
        raise ValidationError("Only JPEG, PNG, and WebP images are supported.")
