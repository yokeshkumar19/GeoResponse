from datetime import datetime
from typing import Literal
from pydantic import BaseModel

from app.schemas.detection import BoundingBox

GeorefTier = Literal[
    "drone_projected",
    "exif_gps_only",
    "approximate_map_context",
    "ungeoreferenced",
]

GeorefDisplayStatus = Literal[
    "Georeferenced",
    "Approximate location only",
    "Not enough metadata",
]

ObjectCategoryGroup = Literal["person", "vehicle", "building", "other"]


class CameraMetadata(BaseModel):
    make: str | None = None
    model: str | None = None
    focal_length_mm: float | None = None
    focal_length_35mm: float | None = None
    image_width_px: int | None = None
    image_height_px: int | None = None
    gps_altitude_m: float | None = None
    relative_altitude_m: float | None = None
    gimbal_pitch_deg: float | None = None
    gimbal_yaw_deg: float | None = None
    gimbal_roll_deg: float | None = None
    flight_yaw_deg: float | None = None


class ExifExtractionResult(BaseModel):
    has_exif_gps: bool
    exif_latitude: float | None = None
    exif_longitude: float | None = None
    camera: CameraMetadata
    missing_fields: list[str]


class GeoreferencedObject(BaseModel):
    object_index: int
    label: str
    category_group: ObjectCategoryGroup
    confidence: float
    bbox: BoundingBox
    bbox_center_px: tuple[float, float]
    latitude: float | None = None
    longitude: float | None = None
    location_tier: GeorefTier
    georef_status: GeorefDisplayStatus
    georeferencing_method: str
    uncertainty_meters: float | None = None
    is_projected: bool
    note: str
    failure_reasons: list[str] = []


class GeoreferenceResponse(BaseModel):
    image_id: str
    filename: str
    status: GeorefTier
    georef_status: GeorefDisplayStatus
    status_label: str
    georeferencing_method: str
    image_latitude: float | None = None
    image_longitude: float | None = None
    image_uncertainty_meters: float | None = None
    map_context_latitude: float | None = None
    map_context_longitude: float | None = None
    exif: ExifExtractionResult
    gsd_cm_per_px: float | None = None
    footprint_width_m: float | None = None
    footprint_height_m: float | None = None
    objects: list[GeoreferencedObject]
    calibration_and_terrain_notes: list[str]
    analyzed_at: datetime
