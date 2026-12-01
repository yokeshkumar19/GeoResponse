from datetime import datetime
from typing import Literal
from pydantic import BaseModel

LocationSource = Literal["map_click", "manual_entry", "unspecified"]


class ImageMetadataResponse(BaseModel):
    id: str
    filename: str
    content_type: str
    size_bytes: int
    title: str | None = None
    notes: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_source: LocationSource
    location_accuracy_note: str
    uploaded_at: datetime
    file_url: str


class ImageListResponse(BaseModel):
    items: list[ImageMetadataResponse]
    count: int
