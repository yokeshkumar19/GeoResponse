from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

from app.schemas.georeferencing import GeorefDisplayStatus

AgentStatus = Literal[
    "pending",
    "running",
    "completed",
    "completed_with_warnings",
    "failed",
    "skipped",
]


class ResourceInventory(BaseModel):
    rescue_teams: int = Field(default=4, ge=0, le=500)
    medical_units: int = Field(default=2, ge=0, le=500)
    heavy_machinery: int = Field(default=1, ge=0, le=500)
    emergency_vehicles: int = Field(default=3, ge=0, le=500)


class OrchestrationRequest(BaseModel):
    target_image_ids: list[str] = Field(..., min_length=1)
    before_image_id: str | None = None
    after_image_id: str | None = None
    confidence_threshold: float = Field(default=0.25, ge=0.05, le=0.95)
    change_sensitivity: float = Field(default=0.5, ge=0.1, le=0.9)
    resources: ResourceInventory = Field(default_factory=ResourceInventory)


class AgentStepTrace(BaseModel):
    agent_id: str
    agent_name: str
    responsibility: str
    status: AgentStatus
    started_at: datetime
    completed_at: datetime
    duration_ms: float
    input_summary: dict[str, Any]
    output_summary: dict[str, Any]
    errors: list[str] = []
    missing_information: list[str] = []
    uncertainties: list[str] = []


class AreaAssessmentSummary(BaseModel):
    image_id: str
    filename: str
    title: str | None = None
    people_count: int
    vehicle_count: int
    building_count: int
    other_count: int
    georef_status: GeorefDisplayStatus
    coordinates: tuple[float, float] | None = None
    uncertainty_meters: float | None = None
    accessibility_note: str
    changed_regions: int
    changed_area_pct: float
    priority_score: float
    priority_tier: Literal["High", "Medium", "Low"]
    priority_rationale: list[str]
    allocated_resources: dict[str, int]
    unmet_needs: dict[str, int]


class FinalResponseReport(BaseModel):
    human_review_required: bool = True
    disclaimer: str
    situation_summary: str
    detected_objects_summary: dict[str, int]
    geographic_findings: list[str]
    observed_changes_summary: str
    resource_availability: ResourceInventory
    identified_shortages: dict[str, int]
    recommended_priorities: list[AreaAssessmentSummary]
    supporting_evidence: list[str]
    conflicting_or_missing_info: list[str]
    uncertainties_requiring_human_review: list[str]


class OrchestrationRunResponse(BaseModel):
    run_id: str
    status: Literal["completed", "completed_with_warnings", "failed"]
    created_at: datetime
    agent_traces: list[AgentStepTrace]
    report: FinalResponseReport


class OrchestrationHistoryResponse(BaseModel):
    runs: list[OrchestrationRunResponse]
    count: int
