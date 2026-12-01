from datetime import datetime, timezone
import json
from pathlib import Path
import re
from typing import Literal
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse

from app.core.config import Settings, get_settings
from app.schemas.images import ImageListResponse, ImageMetadataResponse, LocationSource

router = APIRouter(prefix="/images", tags=["Image Input"])

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/tiff",
}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}
MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB


def _metadata_path(upload_dir: Path) -> Path:
    return upload_dir / "metadata.json"


def _load_metadata(upload_dir: Path) -> list[dict]:
    meta_file = _metadata_path(upload_dir)
    if not meta_file.exists():
        return []
    try:
        raw = json.loads(meta_file.read_text(encoding="utf-8"))
        return raw if isinstance(raw, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_metadata(upload_dir: Path, records: list[dict]) -> None:
    upload_dir.mkdir(parents=True, exist_ok=True)
    meta_file = _metadata_path(upload_dir)
    meta_file.write_text(json.dumps(records, indent=2), encoding="utf-8")


def _sanitize_filename(name: str | None) -> str:
    base = Path(name or "upload.jpg").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "upload.jpg"


def _accuracy_note(
    latitude: float | None,
    longitude: float | None,
    source: LocationSource,
) -> str:
    if latitude is None or longitude is None:
        return "No coordinates provided"
    if source == "manual_entry":
        return "Approximate manually entered coordinates (not drone-georeferenced)"
    return "Approximate user-selected map location (not drone-georeferenced)"


@router.get("", response_model=ImageListResponse, summary="List uploaded disaster images")
def list_images(settings: Settings = Depends(get_settings)) -> ImageListResponse:
    """Return uploaded image records with their saved approximate location metadata."""
    records = _load_metadata(settings.upload_dir)
    items = [
        ImageMetadataResponse(
            id=r["id"],
            filename=r["filename"],
            content_type=r["content_type"],
            size_bytes=r["size_bytes"],
            title=r.get("title"),
            notes=r.get("notes"),
            latitude=r.get("latitude"),
            longitude=r.get("longitude"),
            location_source=r.get("location_source", "unspecified"),
            location_accuracy_note=r.get(
                "location_accuracy_note",
                _accuracy_note(
                    r.get("latitude"),
                    r.get("longitude"),
                    r.get("location_source", "unspecified"),
                ),
            ),
            uploaded_at=r["uploaded_at"],
            file_url=f"{settings.api_v1_prefix}/images/{r['id']}/file",
        )
        for r in reversed(records)
    ]
    return ImageListResponse(items=items, count=len(items))


@router.post(
    "/upload",
    response_model=ImageMetadataResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload disaster image with optional approximate location",
)
async def upload_image(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    notes: str | None = Form(default=None),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    location_source: Literal["map_click", "manual_entry", "unspecified"] = Form(
        default="unspecified"
    ),
    settings: Settings = Depends(get_settings),
) -> ImageMetadataResponse:
    """Store an uploaded image and its optional user-selected map or manual coordinates."""
    if (latitude is None) != (longitude is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Both latitude and longitude must be provided together.",
        )

    if latitude is not None and not (-90.0 <= latitude <= 90.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Latitude must be between -90 and 90 degrees.",
        )

    if longitude is not None and not (-180.0 <= longitude <= 180.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Longitude must be between -180 and 180 degrees.",
        )

    safe_name = _sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    content_type = (file.content_type or "application/octet-stream").lower()

    if content_type not in ALLOWED_CONTENT_TYPES and ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Upload JPEG, PNG, WebP, or TIFF imagery.",
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(contents) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds maximum 25 MB upload limit.",
        )

    image_id = uuid.uuid4().hex[:12]
    stored_filename = f"{image_id}_{safe_name}"
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    target_path = settings.upload_dir / stored_filename
    target_path.write_bytes(contents)

    resolved_source: LocationSource = (
        "unspecified"
        if latitude is None or longitude is None
        else ("manual_entry" if location_source == "manual_entry" else "map_click")
    )
    rounded_lat = round(latitude, 6) if latitude is not None else None
    rounded_lng = round(longitude, 6) if longitude is not None else None
    accuracy_note = _accuracy_note(rounded_lat, rounded_lng, resolved_source)
    uploaded_at = datetime.now(timezone.utc)

    record = {
        "id": image_id,
        "filename": safe_name,
        "stored_filename": stored_filename,
        "content_type": content_type,
        "size_bytes": len(contents),
        "title": title.strip() if title and title.strip() else None,
        "notes": notes.strip() if notes and notes.strip() else None,
        "latitude": rounded_lat,
        "longitude": rounded_lng,
        "location_source": resolved_source,
        "location_accuracy_note": accuracy_note,
        "uploaded_at": uploaded_at.isoformat(),
    }

    records = _load_metadata(settings.upload_dir)
    records.append(record)
    _save_metadata(settings.upload_dir, records)

    return ImageMetadataResponse(
        id=record["id"],
        filename=record["filename"],
        content_type=record["content_type"],
        size_bytes=record["size_bytes"],
        title=record["title"],
        notes=record["notes"],
        latitude=record["latitude"],
        longitude=record["longitude"],
        location_source=resolved_source,
        location_accuracy_note=accuracy_note,
        uploaded_at=uploaded_at,
        file_url=f"{settings.api_v1_prefix}/images/{image_id}/file",
    )


@router.get("/{image_id}/file", summary="Fetch uploaded image file")
def get_image_file(
    image_id: str,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    """Serve the stored image binary for previewing in the dashboard."""
    records = _load_metadata(settings.upload_dir)
    match = next((r for r in records if r["id"] == image_id), None)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found.")

    base_dir = settings.upload_dir.resolve()
    file_path = (base_dir / match["stored_filename"]).resolve()
    if not file_path.is_relative_to(base_dir) or not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored image file is missing.",
        )

    return FileResponse(
        path=file_path,
        media_type=match["content_type"],
        filename=match["filename"],
    )


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete uploaded image")
def delete_image(
    image_id: str,
    settings: Settings = Depends(get_settings),
) -> None:
    """Remove an uploaded image and its metadata record."""
    records = _load_metadata(settings.upload_dir)
    match = next((r for r in records if r["id"] == image_id), None)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found.")

    file_path = settings.upload_dir / match["stored_filename"]
    if file_path.exists():
        file_path.unlink()

    annotated_path = settings.annotated_dir / f"{image_id}_annotated.jpg"
    if annotated_path.exists():
        annotated_path.unlink()

    remaining = [r for r in records if r["id"] != image_id]
    _save_metadata(settings.upload_dir, remaining)
