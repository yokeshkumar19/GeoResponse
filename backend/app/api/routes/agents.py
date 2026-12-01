from fastapi import APIRouter, Depends, HTTPException, status

from app.agents.central_planning_agent import CentralPlanningAgent
from app.api.routes.images import _load_metadata
from app.core.config import Settings, get_settings
from app.schemas.orchestration import (
    OrchestrationHistoryResponse,
    OrchestrationRequest,
    OrchestrationRunResponse,
)

router = APIRouter(prefix="/agents", tags=["Agentic AI Orchestration"])


@router.post(
    "/orchestrate",
    response_model=OrchestrationRunResponse,
    summary="Execute the Central Planning Agent orchestration workflow",
)
def run_orchestration(
    payload: OrchestrationRequest,
    settings: Settings = Depends(get_settings),
) -> OrchestrationRunResponse:
    """Coordinate Image Analysis, Geospatial, Change Detection, and Resource Allocation agents."""
    records = _load_metadata(settings.upload_dir)
    by_id = {r["id"]: r for r in records}

    target_records = []
    for img_id in payload.target_image_ids:
        rec = by_id.get(img_id)
        if not rec:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Target image '{img_id}' not found.",
            )
        target_records.append(rec)

    before_rec = None
    after_rec = None
    if payload.before_image_id and payload.after_image_id:
        before_rec = by_id.get(payload.before_image_id)
        after_rec = by_id.get(payload.after_image_id)
        if not before_rec:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"BEFORE image '{payload.before_image_id}' not found.",
            )
        if not after_rec:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"AFTER image '{payload.after_image_id}' not found.",
            )

    planner = CentralPlanningAgent(settings)
    return planner.orchestrate(
        req=payload,
        target_records=target_records,
        before_record=before_rec,
        after_record=after_rec,
    )


@router.get(
    "/history",
    response_model=OrchestrationHistoryResponse,
    summary="List recent agent orchestration runs",
)
def get_orchestration_history(
    settings: Settings = Depends(get_settings),
) -> OrchestrationHistoryResponse:
    """Return persisted orchestration execution traces and reports."""
    runs = CentralPlanningAgent.load_history(settings)
    return OrchestrationHistoryResponse(runs=runs, count=len(runs))
