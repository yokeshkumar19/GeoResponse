from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

from app.schemas.georeferencing import GeorefDisplayStatus

AssessmentStatus = Literal["Pending", "Under Review", "Approved", "Completed"]
PriorityTier = Literal["High", "Medium", "Low"]


class AssessmentCreateRequest(BaseModel):
    image_id: str
    before_image_id: str | None = None
    after_image_id: str | None = None
    confidence_threshold: float = Field(default=0.25, ge=0.05, le=0.95)
    reviewer_notes: str | None = None


class AssessmentStatusUpdateRequest(BaseModel):
    status: AssessmentStatus
    reviewer_notes: str | None = None


class AssessmentRecord(BaseModel):
    assessment_id: str
    image_id: str
    filename: str
    title: str | None = None
    submitted_at: datetime
    updated_at: datetime
    status: AssessmentStatus
    priority_tier: PriorityTier
    priority_score: float
    priority_explanation: list[str]
    location_label: str
    georef_status: GeorefDisplayStatus
    latitude: float | None = None
    longitude: float | None = None
    uncertainty_meters: float | None = None
    detected_objects_counts: dict[str, int]
    total_detections: int
    change_detection_summary: str | None = None
    changed_regions_count: int = 0
    changed_area_pct: float = 0.0
    original_image_url: str
    annotated_image_url: str | None = None
    overlay_image_url: str | None = None
    reviewer_notes: str | None = None


class AssessmentListResponse(BaseModel):
    items: list[AssessmentRecord]
    count: int
