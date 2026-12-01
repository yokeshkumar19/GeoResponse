from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.routes.images import _load_metadata
from app.core.config import Settings, get_settings
from app.schemas.assessments import (
    AssessmentCreateRequest,
    AssessmentListResponse,
    AssessmentRecord,
    AssessmentStatus,
    AssessmentStatusUpdateRequest,
    PriorityTier,
)
from app.services.assessments import AssessmentNotFoundError, AssessmentService
from app.services.object_detection import ModelLoadError, ObjectDetectionError, UnsupportedImageError

router = APIRouter(prefix="/assessments", tags=["Assessment Queue"])


def get_assessment_service(
    settings: Settings = Depends(get_settings),
) -> AssessmentService:
    return AssessmentService(settings)


@router.get(
    "",
    response_model=AssessmentListResponse,
    summary="List, search, filter, and sort disaster assessments",
)
def list_assessments(
    search: str | None = Query(default=None),
    status_filter: AssessmentStatus | None = Query(default=None, alias="status"),
    priority: PriorityTier | None = Query(default=None),
    sort_by: str = Query(default="submitted_at"),
    sort_order: str = Query(default="desc"),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentListResponse:
    items = service.list_assessments(
        search=search,
        status=status_filter,
        priority=priority,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    return AssessmentListResponse(items=items, count=len(items))


@router.post(
    "",
    response_model=AssessmentRecord,
    status_code=status.HTTP_201_CREATED,
    summary="Submit an uploaded image as a disaster assessment",
)
def create_assessment(
    payload: AssessmentCreateRequest,
    settings: Settings = Depends(get_settings),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentRecord:
    records = _load_metadata(settings.upload_dir)
    by_id = {r["id"]: r for r in records}

    image_rec = by_id.get(payload.image_id)
    if not image_rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Uploaded image '{payload.image_id}' not found.",
        )

    before_rec = None
    after_rec = None
    if payload.before_image_id and payload.after_image_id:
        before_rec = by_id.get(payload.before_image_id)
        after_rec = by_id.get(payload.after_image_id)
        if not before_rec or not after_rec:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected BEFORE or AFTER image was not found.",
            )

    try:
        return service.create_assessment(
            req=payload,
            image_record=image_rec,
            before_record=before_rec,
            after_record=after_rec,
        )
    except UnsupportedImageError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (ModelLoadError, ObjectDetectionError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.get(
    "/{assessment_id}",
    response_model=AssessmentRecord,
    summary="Get individual assessment details",
)
def get_assessment(
    assessment_id: str,
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentRecord:
    try:
        return service.get_assessment(assessment_id)
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch(
    "/{assessment_id}/status",
    response_model=AssessmentRecord,
    summary="Update assessment review status and notes",
)
def update_assessment_status(
    assessment_id: str,
    payload: AssessmentStatusUpdateRequest,
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentRecord:
    try:
        return service.update_status(
            assessment_id=assessment_id,
            status=payload.status,
            reviewer_notes=payload.reviewer_notes,
        )
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete(
    "/{assessment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an assessment record",
)
def delete_assessment(
    assessment_id: str,
    service: AssessmentService = Depends(get_assessment_service),
) -> None:
    try:
        service.delete_assessment(assessment_id)
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
