from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

TeamCategory = Literal[
    "Rescue",
    "Medical",
    "Fire and Safety",
    "Transportation",
    "Engineering Support",
]

UnitStatus = Literal[
    "Available",
    "Assigned",
    "En Route",
    "On Site",
    "Completed",
    "Unavailable",
]


class ResponseTeamCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    category: TeamCategory
    personnel_count: int = Field(default=6, ge=1, le=200)
    base_location: str = Field(..., min_length=2, max_length=160)
    contact_channel: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    status: UnitStatus = "Available"
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    location_verified: bool = False


class ResponseTeamUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    category: TeamCategory | None = None
    personnel_count: int | None = Field(default=None, ge=1, le=200)
    base_location: str | None = Field(default=None, min_length=2, max_length=160)
    contact_channel: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    status: UnitStatus | None = None


class ResponseTeam(BaseModel):
    team_id: str
    name: str
    category: TeamCategory
    personnel_count: int
    base_location: str
    contact_channel: str | None = None
    notes: str | None = None
    status: UnitStatus
    assigned_assessment_id: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_verified: bool = False
    created_at: datetime
    updated_at: datetime


class AssessmentResourceRequest(BaseModel):
    assessment_id: str
    title: str
    location_label: str
    priority_tier: str
    priority_score: float
    assessment_status: str
    requested_by_category: dict[str, int]
    allocated_by_category: dict[str, int]
    shortages_by_category: dict[str, int]
    feasible_recommendation: str


class AllocationCreateRequest(BaseModel):
    assessment_id: str
    team_ids: list[str] = Field(..., min_length=1)
    human_approved: bool = False
    approved_by: str = Field(..., min_length=2, max_length=100)
    notes: str | None = None


class AllocationRecord(BaseModel):
    allocation_id: str
    assessment_id: str
    assessment_title: str
    team_id: str
    team_name: str
    team_category: TeamCategory
    status: UnitStatus
    approved_by: str
    notes: str | None = None
    allocated_at: datetime
    updated_at: datetime


class AllocationStatusUpdateRequest(BaseModel):
    status: UnitStatus


class ResponseSummary(BaseModel):
    total_teams: int
    available_teams: int
    assigned_teams: int
    unavailable_teams: int
    pending_requests: int
    available_by_category: dict[str, int]


class ResponseDashboardResponse(BaseModel):
    summary: ResponseSummary
    teams: list[ResponseTeam]
    requests: list[AssessmentResourceRequest]
    allocations: list[AllocationRecord]
