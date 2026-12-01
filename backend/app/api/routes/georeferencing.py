from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.routes.images import _load_metadata
from app.core.config import Settings, get_settings
from app.schemas.georeferencing import ExifExtractionResult, GeoreferenceResponse
from app.services.georeferencing import GeoreferencingService
from app.services.object_detection import (
    ModelLoadError,
    ObjectDetectionError,
    ObjectDetectionService,
    UnsupportedImageError,
)

router = APIRouter(prefix="/georeference", tags=["Georeferencing Agent"])


class GeoreferenceRequest(BaseModel):
    confidence_threshold: float = Field(default=0.25, ge=0.05, le=0.95)
    run_detection: bool = True


def get_georef_service() -> GeoreferencingService:
    return GeoreferencingService()


def get_detection_service(
    settings: Settings = Depends(get_settings),
) -> ObjectDetectionService:
    return ObjectDetectionService(settings)


@router.get(
    "/{image_id}/exif",
    response_model=ExifExtractionResult,
    summary="Inspect extracted EXIF and drone XMP camera metadata",
)
def inspect_image_exif(
    image_id: str,
    settings: Settings = Depends(get_settings),
    georef_service: GeoreferencingService = Depends(get_georef_service),
) -> ExifExtractionResult:
    """Extract available GPS, altitude, orientation, and camera metadata from an uploaded image."""
    records = _load_metadata(settings.upload_dir)
    match = next((r for r in records if r["id"] == image_id), None)
    if not match:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded image record not found.",
        )

    image_path = settings.upload_dir / match["stored_filename"]
    if not image_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored image file is missing.",
        )

    try:
        return georef_service.extract_metadata(image_path)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to read image metadata: {exc}",
        ) from exc


@router.post(
    "/{image_id}",
    response_model=GeoreferenceResponse,
    summary="Georeference an uploaded image and its detected objects",
)
def georeference_image(
    image_id: str,
    payload: GeoreferenceRequest | None = None,
    settings: Settings = Depends(get_settings),
    georef_service: GeoreferencingService = Depends(get_georef_service),
    detection_service: ObjectDetectionService = Depends(get_detection_service),
) -> GeoreferenceResponse:
    """Connect detected objects and image metadata to geographic coordinates and uncertainty."""
    records = _load_metadata(settings.upload_dir)
    match = next((r for r in records if r["id"] == image_id), None)
    if not match:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded image record not found.",
        )

    image_path = settings.upload_dir / match["stored_filename"]
    if not image_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored image file is missing.",
        )

    req = payload or GeoreferenceRequest()
    detection_result = None

    if req.run_detection:
        try:
            detection_result = detection_service.detect_on_file(
                image_id=image_id,
                filename=match["filename"],
                image_path=image_path,
                confidence_threshold=req.confidence_threshold,
            )
        except UnsupportedImageError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        except (ModelLoadError, ObjectDetectionError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

    return georef_service.georeference_image(
        image_id=image_id,
        filename=match["filename"],
        image_path=image_path,
        map_context_lat=match.get("latitude"),
        map_context_lng=match.get("longitude"),
        detection=detection_result,
    )
