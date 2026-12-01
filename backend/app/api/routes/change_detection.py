from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.routes.images import _load_metadata
from app.core.config import Settings, get_settings
from app.schemas.change_detection import (
    ChangeDetectionRequest,
    ChangeDetectionResponse,
)
from app.services.change_detection import ChangeDetectionService
from app.services.object_detection import UnsupportedImageError

router = APIRouter(prefix="/change-detection", tags=["Change Detection Agent"])


def get_change_detection_service(
    settings: Settings = Depends(get_settings),
) -> ChangeDetectionService:
    return ChangeDetectionService(settings)


@router.post(
    "",
    response_model=ChangeDetectionResponse,
    summary="Compare BEFORE and AFTER images and detect changed regions",
)
def run_change_detection(
    payload: ChangeDetectionRequest,
    settings: Settings = Depends(get_settings),
    service: ChangeDetectionService = Depends(get_change_detection_service),
) -> ChangeDetectionResponse:
    """Align two multi-temporal images with OpenCV and identify changed regions."""
    records = _load_metadata(settings.upload_dir)
    before_rec = next((r for r in records if r["id"] == payload.before_image_id), None)
    after_rec = next((r for r in records if r["id"] == payload.after_image_id), None)

    if not before_rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="BEFORE image record not found.",
        )
    if not after_rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="AFTER image record not found.",
        )

    try:
        return service.detect_changes(
            before_record=before_rec,
            after_record=after_rec,
            sensitivity=payload.sensitivity,
        )
    except UnsupportedImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get(
    "/overlay/{pair_key}",
    summary="Fetch visual change-detection overlay image",
)
def get_change_overlay(
    pair_key: str,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    """Serve the generated change-detection overlay JPEG."""
    safe_key = "".join(c for c in pair_key if c.isalnum() or c in ("_", "-"))
    base_dir = settings.change_detection_dir.resolve()
    overlay_path = (base_dir / f"{safe_key}_overlay.jpg").resolve()
    if not overlay_path.is_relative_to(base_dir) or not overlay_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Change-detection overlay not found. Run change detection first.",
        )

    return FileResponse(
        path=overlay_path,
        media_type="image/jpeg",
        filename=f"{safe_key}_overlay.jpg",
    )
