from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.config import Settings, get_settings
from app.schemas.response_units import (
    AllocationCreateRequest,
    AllocationRecord,
    AllocationStatusUpdateRequest,
    ResponseDashboardResponse,
    ResponseTeam,
    ResponseTeamCreateRequest,
    ResponseTeamUpdateRequest,
)
from app.services.assessments import AssessmentNotFoundError
from app.services.response_units import (
    CapacityValidationError,
    ResponseUnitError,
    ResponseUnitService,
    TeamNotFoundError,
)

router = APIRouter(prefix="/response-units", tags=["Response Units"])


def get_response_service(
    settings: Settings = Depends(get_settings),
) -> ResponseUnitService:
    return ResponseUnitService(settings)


@router.get(
    "/dashboard",
    response_model=ResponseDashboardResponse,
    summary="Get response unit summary, teams, assessment requests, and allocation history",
)
def get_response_dashboard(
    search: str | None = Query(default=None),
    service: ResponseUnitService = Depends(get_response_service),
) -> ResponseDashboardResponse:
    return service.get_dashboard(search=search)


@router.post(
    "/teams",
    response_model=ResponseTeam,
    status_code=status.HTTP_201_CREATED,
    summary="Add a new response team",
)
def create_team(
    payload: ResponseTeamCreateRequest,
    service: ResponseUnitService = Depends(get_response_service),
) -> ResponseTeam:
    return service.create_team(payload)


@router.patch(
    "/teams/{team_id}",
    response_model=ResponseTeam,
    summary="Update response team details or availability status",
)
def update_team(
    team_id: str,
    payload: ResponseTeamUpdateRequest,
    service: ResponseUnitService = Depends(get_response_service),
) -> ResponseTeam:
    try:
        return service.update_team(team_id, payload)
    except TeamNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete(
    "/teams/{team_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a response team",
)
def delete_team(
    team_id: str,
    service: ResponseUnitService = Depends(get_response_service),
) -> None:
    try:
        service.delete_team(team_id)
    except TeamNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/allocations",
    response_model=list[AllocationRecord],
    status_code=status.HTTP_201_CREATED,
    summary="Allocate available response teams to an assessment with human approval",
)
def create_allocations(
    payload: AllocationCreateRequest,
    service: ResponseUnitService = Depends(get_response_service),
) -> list[AllocationRecord]:
    try:
        return service.allocate_teams(payload)
    except (TeamNotFoundError, AssessmentNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except CapacityValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch(
    "/allocations/{allocation_id}/status",
    response_model=AllocationRecord,
    summary="Update allocation status (En Route, On Site, Completed, etc.)",
)
def update_allocation_status(
    allocation_id: str,
    payload: AllocationStatusUpdateRequest,
    service: ResponseUnitService = Depends(get_response_service),
) -> AllocationRecord:
    try:
        return service.update_allocation_status(allocation_id, payload.status)
    except ResponseUnitError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
