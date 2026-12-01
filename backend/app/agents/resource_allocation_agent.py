import math
from typing import Any

from app.agents.base import AgentExecutionContext, BaseAgent
from app.schemas.orchestration import ResourceInventory


class ResourceAllocationAgent(BaseAgent):
    """Evaluates area-wise resource requirements, allocates within limits, and flags shortages."""

    agent_id = "resource-allocation-agent"
    agent_name = "Resource Allocation Agent"
    responsibility = (
        "Evaluate area-wise rescue/medical/machinery requirements, allocate available "
        "resources strictly within inventory constraints, and identify shortages."
    )

    @staticmethod
    def _estimate_requirements(area: dict[str, Any]) -> dict[str, int]:
        people = area["people_count"]
        vehicles = area["vehicle_count"]
        buildings = area["building_count"]
        changed_regions = area["changed_regions"]
        changed_pct = area["changed_area_pct"]

        req_rescue = (
            max(1, math.ceil(people / 4))
            if (people > 0 or buildings > 0 or changed_pct >= 5.0)
            else 0
        )
        req_medical = 1 if people >= 2 else 0
        req_machinery = 1 if (buildings > 0 or changed_pct >= 3.0) else 0
        req_vehicles = 1 if (people > 0 or vehicles > 0 or changed_regions > 0) else 0

        return {
            "rescue_teams": req_rescue,
            "medical_units": req_medical,
            "heavy_machinery": req_machinery,
            "emergency_vehicles": req_vehicles,
        }

    def _run(
        self,
        input_summary: dict[str, Any],
        resources: ResourceInventory | None = None,
        ranked_areas: list[dict[str, Any]] | None = None,
        **_: Any,
    ) -> AgentExecutionContext:
        ctx = AgentExecutionContext()
        inventory = resources or ResourceInventory()
        ranked_areas = ranked_areas or []

        remaining = {
            "rescue_teams": inventory.rescue_teams,
            "medical_units": inventory.medical_units,
            "heavy_machinery": inventory.heavy_machinery,
            "emergency_vehicles": inventory.emergency_vehicles,
        }
        total_shortages = {k: 0 for k in remaining}
        allocations_by_id: dict[str, dict[str, dict[str, int]]] = {}

        for area in ranked_areas:
            req = self._estimate_requirements(area)
            allocated: dict[str, int] = {}
            unmet: dict[str, int] = {}

            for key, needed in req.items():
                avail = remaining[key]
                give = min(needed, avail)
                allocated[key] = give
                remaining[key] -= give
                short = needed - give
                if short > 0:
                    unmet[key] = short
                    total_shortages[key] += short

            allocations_by_id[area["image_id"]] = {
                "allocated": allocated,
                "unmet": unmet,
            }

        non_zero_shortages = {k: v for k, v in total_shortages.items() if v > 0}
        if non_zero_shortages:
            ctx.uncertainties.append(
                f"Resource shortages identified across prioritized areas: {non_zero_shortages}."
            )

        ctx.output_summary = {
            "areas_evaluated": len(ranked_areas),
            "initial_inventory": inventory.model_dump(),
            "remaining_inventory": remaining,
            "identified_shortages": non_zero_shortages,
        }
        ctx.payload = {
            "allocations_by_id": allocations_by_id,
            "identified_shortages": non_zero_shortages,
            "remaining": remaining,
        }
        return ctx
