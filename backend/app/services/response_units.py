from collections import Counter
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import uuid

from app.core.config import Settings
from app.schemas.assessments import AssessmentRecord
from app.schemas.response_units import (
    AllocationCreateRequest,
    AllocationRecord,
    AssessmentResourceRequest,
    ResponseDashboardResponse,
    ResponseSummary,
    ResponseTeam,
    ResponseTeamCreateRequest,
    ResponseTeamUpdateRequest,
    UnitStatus,
)
from app.services.assessments import AssessmentService
from app.services.georeferencing import _classify_category_group


class ResponseUnitError(Exception):
    """Base error for response unit operations."""


class TeamNotFoundError(ResponseUnitError):
    """Raised when a team record is missing."""


class CapacityValidationError(ResponseUnitError):
    """Raised when allocation violates capacity, availability, or approval rules."""


ACTIVE_ASSIGNED_STATUSES = {"Assigned", "En Route", "On Site"}


class ResponseUnitService:
    """Manages persistent response teams, assessment requests, and allocations."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.assessment_service = AssessmentService(settings)

    def _teams_path(self) -> Path:
        return self.settings.upload_dir / "response_teams.json"

    def _allocations_path(self) -> Path:
        return self.settings.upload_dir / "allocations.json"

    def _load_teams(self) -> list[ResponseTeam]:
        path = self._teams_path()
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return [ResponseTeam.model_validate(item) for item in raw] if isinstance(raw, list) else []
        except Exception:
            return []

    def _save_teams(self, teams: list[ResponseTeam]) -> None:
        self.settings.upload_dir.mkdir(parents=True, exist_ok=True)
        self._teams_path().write_text(
            json.dumps([t.model_dump(mode="json") for t in teams], indent=2),
            encoding="utf-8",
        )

    def _load_allocations(self) -> list[AllocationRecord]:
        path = self._allocations_path()
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return [AllocationRecord.model_validate(item) for item in raw] if isinstance(raw, list) else []
        except Exception:
            return []

    def _save_allocations(self, allocations: list[AllocationRecord]) -> None:
        self.settings.upload_dir.mkdir(parents=True, exist_ok=True)
        self._allocations_path().write_text(
            json.dumps([a.model_dump(mode="json") for a in allocations], indent=2),
            encoding="utf-8",
        )

    @staticmethod
    def _derive_requested_categories(asm: AssessmentRecord) -> dict[str, int]:
        groups = {"person": 0, "vehicle": 0, "building": 0, "other": 0}
        for label, count in asm.detected_objects_counts.items():
            groups[_classify_category_group(label)] += count

        people = groups["person"]
        buildings = groups["building"]
        vehicles = groups["vehicle"]
        changed_pct = asm.changed_area_pct

        req = {
            "Rescue": max(1, math.ceil(people / 4)) if (people > 0 or changed_pct >= 5.0) else 0,
            "Medical": 1 if people >= 2 else 0,
            "Fire and Safety": 1 if (buildings > 0 or changed_pct >= 8.0) else 0,
            "Transportation": 1 if (people > 0 or vehicles > 0) else 0,
            "Engineering Support": 1 if (buildings > 0 or changed_pct >= 3.0) else 0,
        }
        return {k: v for k, v in req.items() if v > 0}

    def get_dashboard(self, search: str | None = None) -> ResponseDashboardResponse:
        teams = self._load_teams()
        allocations = self._load_allocations()
        assessments = self.assessment_service.list_assessments(
            sort_by="priority_score", sort_order="desc"
        )

        avail_by_cat: Counter[str] = Counter()
        for t in teams:
            if t.status == "Available":
                avail_by_cat[t.category] += 1

        active_assessments = [a for a in assessments if a.status != "Completed"]
        requests: list[AssessmentResourceRequest] = []
        pending_count = 0

        for asm in active_assessments:
            req_cats = self._derive_requested_categories(asm)
            if not req_cats:
                continue

            alloc_cats: Counter[str] = Counter()
            for al in allocations:
                if al.assessment_id == asm.assessment_id and al.status in ACTIVE_ASSIGNED_STATUSES:
                    alloc_cats[al.team_category] += 1

            shortages: dict[str, int] = {}
            rec_parts: list[str] = []
            for cat, needed in req_cats.items():
                already = alloc_cats.get(cat, 0)
                remaining_need = max(0, needed - already)
                if remaining_need > 0:
                    avail = avail_by_cat.get(cat, 0)
                    feasible = min(remaining_need, avail)
                    if feasible > 0:
                        rec_parts.append(f"Assign {feasible} {cat}")
                    if remaining_need > avail:
                        shortages[cat] = remaining_need - avail

            if any(max(0, n - alloc_cats.get(c, 0)) > 0 for c, n in req_cats.items()):
                pending_count += 1

            recommendation = (
                "; ".join(rec_parts)
                if rec_parts
                else ("All requested categories covered" if not shortages else "No available teams in needed categories")
            )

            requests.append(
                AssessmentResourceRequest(
                    assessment_id=asm.assessment_id,
                    title=asm.title or asm.filename,
                    location_label=asm.location_label,
                    priority_tier=asm.priority_tier,
                    priority_score=asm.priority_score,
                    assessment_status=asm.status,
                    requested_by_category=req_cats,
                    allocated_by_category=dict(alloc_cats),
                    shortages_by_category=shortages,
                    feasible_recommendation=recommendation,
                )
            )

        filtered_teams = teams
        if search and search.strip():
            q = search.strip().lower()
            filtered_teams = [
                t
                for t in teams
                if q in t.team_id.lower()
                or q in t.name.lower()
                or q in t.category.lower()
                or q in t.base_location.lower()
            ]

        summary = ResponseSummary(
            total_teams=len(teams),
            available_teams=sum(1 for t in teams if t.status == "Available"),
            assigned_teams=sum(1 for t in teams if t.status in ACTIVE_ASSIGNED_STATUSES),
            unavailable_teams=sum(1 for t in teams if t.status == "Unavailable"),
            pending_requests=pending_count,
            available_by_category=dict(avail_by_cat),
        )

        return ResponseDashboardResponse(
            summary=summary,
            teams=filtered_teams,
            requests=requests,
            allocations=allocations,
        )

    def create_team(self, payload: ResponseTeamCreateRequest) -> ResponseTeam:
        teams = self._load_teams()
        now = datetime.now(timezone.utc)
        team = ResponseTeam(
            team_id=f"UNIT-{uuid.uuid4().hex[:5].upper()}",
            name=payload.name.strip(),
            category=payload.category,
            personnel_count=payload.personnel_count,
            base_location=payload.base_location.strip(),
            contact_channel=payload.contact_channel.strip() if payload.contact_channel else None,
            notes=payload.notes.strip() if payload.notes else None,
            status=payload.status,
            assigned_assessment_id=None,
            latitude=payload.latitude,
            longitude=payload.longitude,
            location_verified=payload.location_verified,
            created_at=now,
            updated_at=now,
        )
        teams.insert(0, team)
        self._save_teams(teams)
        return team

    def update_team(self, team_id: str, payload: ResponseTeamUpdateRequest) -> ResponseTeam:
        teams = self._load_teams()
        for idx, team in enumerate(teams):
            if team.team_id == team_id:
                updates = payload.model_dump(exclude_unset=True)
                if "status" in updates and updates["status"] in ("Available", "Unavailable", "Completed"):
                    updates["assigned_assessment_id"] = None
                updates["updated_at"] = datetime.now(timezone.utc)
                updated = team.model_copy(update=updates)
                teams[idx] = updated
                self._save_teams(teams)
                return updated
        raise TeamNotFoundError(f"Response team '{team_id}' not found.")

    def delete_team(self, team_id: str) -> None:
        teams = self._load_teams()
        remaining = [t for t in teams if t.team_id != team_id]
        if len(remaining) == len(teams):
            raise TeamNotFoundError(f"Response team '{team_id}' not found.")
        self._save_teams(remaining)

    def allocate_teams(self, payload: AllocationCreateRequest) -> list[AllocationRecord]:
        if not payload.human_approved:
            raise CapacityValidationError(
                "Authorised human approval is required before allocating response teams."
            )

        asm = self.assessment_service.get_assessment(payload.assessment_id)

        teams = self._load_teams()
        by_id = {t.team_id: t for t in teams}
        unique_ids = list(dict.fromkeys(payload.team_ids))

        selected_teams: list[ResponseTeam] = []
        for tid in unique_ids:
            team = by_id.get(tid)
            if not team:
                raise TeamNotFoundError(f"Response team '{tid}' not found.")
            if team.status != "Available":
                raise CapacityValidationError(
                    f"Team '{team.name}' ({team.team_id}) is currently '{team.status}' and cannot be allocated."
                )
            selected_teams.append(team)

        now = datetime.now(timezone.utc)
        allocations = self._load_allocations()
        created: list[AllocationRecord] = []

        for team in selected_teams:
            rec = AllocationRecord(
                allocation_id=f"ALC-{uuid.uuid4().hex[:6].upper()}",
                assessment_id=asm.assessment_id,
                assessment_title=asm.title or asm.filename,
                team_id=team.team_id,
                team_name=team.name,
                team_category=team.category,
                status="Assigned",
                approved_by=payload.approved_by.strip(),
                notes=payload.notes.strip() if payload.notes else None,
                allocated_at=now,
                updated_at=now,
            )
            allocations.insert(0, rec)
            created.append(rec)

            for idx, t in enumerate(teams):
                if t.team_id == team.team_id:
                    teams[idx] = t.model_copy(
                        update={
                            "status": "Assigned",
                            "assigned_assessment_id": asm.assessment_id,
                            "updated_at": now,
                        }
                    )

        self._save_teams(teams)
        self._save_allocations(allocations)
        return created

    def update_allocation_status(
        self, allocation_id: str, new_status: UnitStatus
    ) -> AllocationRecord:
        allocations = self._load_allocations()
        teams = self._load_teams()
        now = datetime.now(timezone.utc)

        for idx, alloc in enumerate(allocations):
            if alloc.allocation_id == allocation_id:
                updated_alloc = alloc.model_copy(
                    update={"status": new_status, "updated_at": now}
                )
                allocations[idx] = updated_alloc
                self._save_allocations(allocations)

                target_team_status: UnitStatus = (
                    "Available" if new_status == "Completed" else new_status
                )
                target_asm_id = (
                    None
                    if target_team_status in ("Available", "Unavailable")
                    else alloc.assessment_id
                )
                for t_idx, team in enumerate(teams):
                    if team.team_id == alloc.team_id:
                        teams[t_idx] = team.model_copy(
                            update={
                                "status": target_team_status,
                                "assigned_assessment_id": target_asm_id,
                                "updated_at": now,
                            }
                        )
                self._save_teams(teams)
                return updated_alloc

        raise ResponseUnitError(f"Allocation '{allocation_id}' not found.")
