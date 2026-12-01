from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

from app.schemas.detection import BoundingBox

AlignmentStatus = Literal["aligned", "failed"]
OverlapStatus = Literal["verified_overlap", "unverified", "mismatch"]


class ChangeDetectionRequest(BaseModel):
    before_image_id: str
    after_image_id: str
    sensitivity: float = Field(default=0.5, ge=0.1, le=0.9)


class ChangedRegion(BaseModel):
    region_index: int
    bbox: BoundingBox
    center_px: tuple[float, float]
    area_px: int
    area_pct: float
    approximate_area_m2: float | None = None
    mean_intensity_diff: float
    latitude: float | None = None
    longitude: float | None = None
    polygon_coords: list[tuple[float, float]] | None = None
    is_georeferenced: bool
    note: str


class ChangeDetectionResponse(BaseModel):
    before_image_id: str
    after_image_id: str
    before_filename: str
    after_filename: str
    before_capture_date: str | None = None
    after_capture_date: str | None = None
    before_date_source: str
    after_date_source: str
    can_compare: bool
    alignment_status: AlignmentStatus
    alignment_message: str
    keypoint_matches: int
    inlier_count: int
    inlier_ratio: float | None = None
    overlap_status: OverlapStatus
    overlap_distance_m: float | None = None
    overlap_message: str
    georeferenced_changes_available: bool
    georeferencing_note: str
    total_changed_regions: int
    total_changed_area_pct: float
    approximate_total_area_m2: float | None = None
    regions: list[ChangedRegion]
    before_image_url: str
    after_image_url: str
    overlay_image_url: str | None = None
    confidence_note: str
    limitations: list[str]
    analyzed_at: datetime
