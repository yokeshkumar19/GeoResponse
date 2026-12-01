from datetime import datetime, timezone
import time
from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse, ModuleReadiness, SystemStatusResponse

router = APIRouter(tags=["System"])

_STARTED_AT = time.monotonic()


@router.get("/health", response_model=HealthResponse, summary="Health check")
def get_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return basic service health and metadata."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/system/status",
    response_model=SystemStatusResponse,
    summary="System and module readiness",
)
def get_system_status(
    settings: Settings = Depends(get_settings),
) -> SystemStatusResponse:
    """Return backend runtime status and foundational module readiness."""
    uptime = round(time.monotonic() - _STARTED_AT, 2)
    modules = [
        ModuleReadiness(
            id="core-api",
            name="Core API Gateway",
            description="FastAPI service, CORS policy, and typed health telemetry.",
            state="ready",
        ),
        ModuleReadiness(
            id="geospatial-ingest",
            name="Image & Location Ingestion",
            description="Disaster imagery upload with OpenStreetMap approximate location tagging.",
            state="ready",
        ),
        ModuleReadiness(
            id="object-detection-agent",
            name="Object Detection Agent",
            description="Local Ultralytics YOLO + OpenCV object detection (people, vehicles).",
            state="ready",
        ),
        ModuleReadiness(
            id="georeferencing-agent",
            name="Georeferencing Agent",
            description="EXIF/drone camera metadata extraction and object coordinate projection.",
            state="ready",
        ),
        ModuleReadiness(
            id="change-detection-agent",
            name="Change Detection Agent",
            description="OpenCV ORB+RANSAC multi-temporal image alignment and change mapping.",
            state="ready",
        ),
        ModuleReadiness(
            id="agentic-assessment",
            name="Agentic Assessment Engine",
            description="Central Planning Agent coordinating detection, georef, change, and resources.",
            state="ready",
        ),
        ModuleReadiness(
            id="dispatch-routing",
            name="Response & Dispatch Routing",
            description="Response team registry, capacity-checked allocation, and status tracking.",
            state="ready",
        ),
    ]

    return SystemStatusResponse(
        status="operational",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        uptime_seconds=uptime,
        timestamp=datetime.now(timezone.utc),
        modules=modules,
    )
