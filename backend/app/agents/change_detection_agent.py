from typing import Any

from app.agents.base import AgentExecutionContext, BaseAgent
from app.core.config import Settings
from app.schemas.change_detection import ChangeDetectionResponse
from app.services.change_detection import ChangeDetectionService
from app.services.object_detection import UnsupportedImageError


class ChangeDetectionAgent(BaseAgent):
    """Wraps existing ChangeDetectionService to summarize before/after visual changes."""

    agent_id = "change-detection-agent"
    agent_name = "Change Detection Agent"
    responsibility = (
        "Retrieve before-and-after comparison results, summarize detected changes, "
        "and distinguish visual changes from confirmed disaster damage."
    )

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.cd_service = ChangeDetectionService(settings)

    def _run(
        self,
        input_summary: dict[str, Any],
        before_record: dict[str, Any] | None = None,
        after_record: dict[str, Any] | None = None,
        sensitivity: float = 0.5,
        **_: Any,
    ) -> AgentExecutionContext:
        ctx = AgentExecutionContext()

        if before_record is None or after_record is None:
            ctx.skipped = True
            ctx.missing_information.append(
                "No BEFORE/AFTER image pair was provided; multi-temporal change detection was skipped."
            )
            ctx.output_summary = {
                "executed": False,
                "reason": "No before/after pair selected.",
            }
            ctx.payload = None
            return ctx

        try:
            cd_res: ChangeDetectionResponse = self.cd_service.detect_changes(
                before_record=before_record,
                after_record=after_record,
                sensitivity=sensitivity,
            )
        except UnsupportedImageError as exc:
            ctx.errors.append(str(exc))
            return ctx

        if not cd_res.can_compare:
            ctx.uncertainties.append(cd_res.alignment_message)
        if cd_res.overlap_status == "unverified":
            ctx.missing_information.append(cd_res.overlap_message)

        ctx.uncertainties.append(
            "Observed pixel/structural changes are visual differences only and do NOT confirm disaster damage without human verification."
        )

        ctx.output_summary = {
            "executed": True,
            "can_compare": cd_res.can_compare,
            "alignment_status": cd_res.alignment_status,
            "overlap_status": cd_res.overlap_status,
            "total_changed_regions": cd_res.total_changed_regions,
            "total_changed_area_pct": cd_res.total_changed_area_pct,
            "approximate_total_area_m2": cd_res.approximate_total_area_m2,
        }
        ctx.payload = cd_res
        return ctx
