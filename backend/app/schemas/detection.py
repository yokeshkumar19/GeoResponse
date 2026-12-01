from datetime import datetime
from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class DetectedObject(BaseModel):
    class_id: int
    label: str
    confidence: float
    bbox: BoundingBox


class DetectionRequest(BaseModel):
    confidence_threshold: float = Field(default=0.25, ge=0.05, le=0.95)


class DetectionResponse(BaseModel):
    image_id: str
    filename: str
    model_name: str
    confidence_threshold: float
    image_width: int
    image_height: int
    total_detections: int
    category_counts: dict[str, int]
    detections: list[DetectedObject]
    original_image_url: str
    annotated_image_url: str
    analyzed_at: datetime
    disclaimer: str
