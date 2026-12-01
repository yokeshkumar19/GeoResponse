from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any
import uuid

from app.agents.base import AgentExecutionContext, BaseAgent
from app.agents.change_detection_agent import ChangeDetectionAgent
from app.agents.geospatial_agent import GeospatialAgent
from app.agents.image_analysis_agent import ImageAnalysisAgent
from app.agents.resource_allocation_agent import ResourceAllocationAgent
from app.core.config import Settings
from app.schemas.change_detection import ChangeDetectionResponse
from app.schemas.georeferencing import GeoreferenceResponse
from app.schemas.orchestration import (
    AgentStepTrace,
    AreaAssessmentSummary,
    FinalResponseReport,
    OrchestrationRequest,
    OrchestrationRunResponse,
)

ADVISORY_DISCLAIMER = (
    "ADVISORY REPORT ONLY: Authorised human review is required before any emergency "
    "response actions are taken. No real-world emergency actions have been executed."
)


class CentralPlanningAgent(BaseAgent):
    """Coordinates all specialised agents and produces an explainable response report."""

    agent_id = "central-planning-agent"
    agent_name = "Central Planning Agent"
    responsibility = (
        "Coordinate specialised agents, resolve missing or conflicting findings, "
        "prioritise areas using multi-factor criteria, and produce an advisory report."
    )

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.image_agent = ImageAnalysisAgent(settings)
        self.geo_agent = GeospatialAgent(settings)
        self.cd_agent = ChangeDetectionAgent(settings)
        self.resource_agent = ResourceAllocationAgent()

    @staticmethod
    def _history_path(settings: Settings) -> Path:
        return settings.upload_dir / "orchestration_history.json"

    @classmethod
    def load_history(cls, settings: Settings) -> list[OrchestrationRunResponse]:
        path = cls._history_path(settings)
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(raw, list):
                return []
            return [OrchestrationRunResponse.model_validate(item) for item in raw]
        except Exception:
            return []

    @classmethod
    def _save_run(cls, settings: Settings, run: OrchestrationRunResponse) -> None:
        settings.upload_dir.mkdir(parents=True, exist_ok=True)
        existing = cls.load_history(settings)
        updated = [run] + existing[:19]
        path = cls._history_path(settings)
        path.write_text(
            json.dumps([r.model_dump(mode="json") for r in updated], indent=2),
            encoding="utf-8",
        )

    def orchestrate(
        self,
        *,
        req: OrchestrationRequest,
        target_records: list[dict[str, Any]],
        before_record: dict[str, Any] | None,
        after_record: dict[str, Any] | None,
    ) -> OrchestrationRunResponse:
        traces: list[AgentStepTrace] = []

        # 1. Image Analysis Agent
        img_trace, img_ctx = self.image_agent.execute(
            input_summary={
                "target_image_ids": req.target_image_ids,
                "confidence_threshold": req.confidence_threshold,
            },
            records=target_records,
            confidence_threshold=req.confidence_threshold,
        )
        traces.append(img_trace)

        detections_by_id = (img_ctx.payload or {}).get("detections_by_id", {})
        per_image_counts = (img_ctx.payload or {}).get("per_image_counts", {})
        totals_by_group = (img_ctx.payload or {}).get(
            "totals", {"person": 0, "vehicle": 0, "building": 0, "other": 0}
        )

        # 2. Geospatial Agent
        geo_trace, geo_ctx = self.geo_agent.execute(
            input_summary={
                "target_image_ids": req.target_image_ids,
                "detections_available": list(detections_by_id.keys()),
            },
            records=target_records,
            detections_by_id=detections_by_id,
        )
        traces.append(geo_trace)
        georef_by_id: dict[str, GeoreferenceResponse] = geo_ctx.payload or {}

        # 3. Change Detection Agent
        cd_trace, cd_ctx = self.cd_agent.execute(
            input_summary={
                "before_image_id": req.before_image_id,
                "after_image_id": req.after_image_id,
                "sensitivity": req.change_sensitivity,
            },
            before_record=before_record,
            after_record=after_record,
            sensitivity=req.change_sensitivity,
        )
        traces.append(cd_trace)
        cd_res: ChangeDetectionResponse | None = cd_ctx.payload

        # 4. Central Planning: Multi-factor scoring (never population alone)
        planning_trace, planning_ctx = self.execute(
            input_summary={
                "areas_count": len(target_records),
                "has_change_detection": cd_res is not None,
                "resources": req.resources.model_dump(),
            },
            target_records=target_records,
            per_image_counts=per_image_counts,
            georef_by_id=georef_by_id,
            cd_res=cd_res,
        )

        ranked_areas: list[dict[str, Any]] = (planning_ctx.payload or {}).get(
            "ranked_areas", []
        )

        # 5. Resource Allocation Agent
        res_trace, res_ctx = self.resource_agent.execute(
            input_summary={
                "resources": req.resources.model_dump(),
                "prioritized_area_ids": [a["image_id"] for a in ranked_areas],
            },
            resources=req.resources,
            ranked_areas=ranked_areas,
        )
        traces.append(res_trace)
        traces.append(planning_trace)

        alloc_payload = res_ctx.payload or {}
        allocations_by_id = alloc_payload.get("allocations_by_id", {})
        identified_shortages = alloc_payload.get("identified_shortages", {})

        # Build prioritized area summaries
        area_summaries: list[AreaAssessmentSummary] = []
        for area in ranked_areas:
            img_id = area["image_id"]
            alloc_info = allocations_by_id.get(img_id, {"allocated": {}, "unmet": {}})
            area_summaries.append(
                AreaAssessmentSummary(
                    image_id=img_id,
                    filename=area["filename"],
                    title=area["title"],
                    people_count=area["people_count"],
                    vehicle_count=area["vehicle_count"],
                    building_count=area["building_count"],
                    other_count=area["other_count"],
                    georef_status=area["georef_status"],
                    coordinates=area["coordinates"],
                    uncertainty_meters=area["uncertainty_meters"],
                    accessibility_note=area["accessibility_note"],
                    changed_regions=area["changed_regions"],
                    changed_area_pct=area["changed_area_pct"],
                    priority_score=area["priority_score"],
                    priority_tier=area["priority_tier"],
                    priority_rationale=area["priority_rationale"],
                    allocated_resources=alloc_info["allocated"],
                    unmet_needs=alloc_info["unmet"],
                )
            )

        # Aggregate findings, conflicts, and human-review uncertainties
        geo_findings = [
            f"{a.filename}: {a.georef_status}"
            + (
                f" at ({a.coordinates[0]:.6f}, {a.coordinates[1]:.6f})"
                if a.coordinates
                else ""
            )
            + (
                f" (±{a.uncertainty_meters} m)"
                if a.uncertainty_meters is not None
                else ""
            )
            for a in area_summaries
        ]

        if cd_res and cd_res.can_compare:
            observed_changes_summary = (
                f"Compared {cd_res.before_filename} -> {cd_res.after_filename}: "
                f"{cd_res.total_changed_regions} changed regions ({cd_res.total_changed_area_pct}% overlap). "
                "Visual changes are unconfirmed and require human inspection."
            )
        elif cd_res:
            observed_changes_summary = f"Comparison inconclusive: {cd_res.alignment_message}"
        else:
            observed_changes_summary = "No before-and-after comparison was run in this orchestration."

        supporting_evidence = [
            f"YOLO detected {totals_by_group['person']} people, {totals_by_group['vehicle']} vehicles, and {totals_by_group['building']} buildings across {len(target_records)} image(s) at {req.confidence_threshold:.0%} confidence.",
            f"Georeferencing status: {', '.join(f'{k}={v}' for k, v in (geo_trace.output_summary.get('status_breakdown') or {}).items())}.",
            observed_changes_summary,
        ]

        conflicts_and_missing: list[str] = []
        uncertainties_review: list[str] = [
            "Authorised human verification is required before dispatching any rescue, medical, or machinery units."
        ]
        for t in traces:
            conflicts_and_missing.extend(t.missing_information)
            uncertainties_review.extend(t.uncertainties)

        # Deduplicate preserving order
        conflicts_and_missing = list(dict.fromkeys(conflicts_and_missing))
        uncertainties_review = list(dict.fromkeys(uncertainties_review))

        situation_summary = (
            f"Assessed {len(area_summaries)} area(s) with {totals_by_group['person']} detected people, "
            f"{totals_by_group['vehicle']} vehicles, and {totals_by_group['building']} buildings. "
            + (
                f"Shortages identified in: {', '.join(identified_shortages.keys())}."
                if identified_shortages
                else "Available resource inventory covered estimated initial needs."
            )
        )

        report = FinalResponseReport(
            human_review_required=True,
            disclaimer=ADVISORY_DISCLAIMER,
            situation_summary=situation_summary,
            detected_objects_summary=totals_by_group,
            geographic_findings=geo_findings,
            observed_changes_summary=observed_changes_summary,
            resource_availability=req.resources,
            identified_shortages=identified_shortages,
            recommended_priorities=area_summaries,
            supporting_evidence=supporting_evidence,
            conflicting_or_missing_info=conflicts_and_missing,
            uncertainties_requiring_human_review=uncertainties_review,
        )

        has_failures = any(t.status == "failed" for t in traces)
        has_warnings = any(t.status == "completed_with_warnings" for t in traces)
        run_status = (
            "failed"
            if has_failures
            else ("completed_with_warnings" if has_warnings else "completed")
        )

        run = OrchestrationRunResponse(
            run_id=uuid.uuid4().hex[:10],
            status=run_status,
            created_at=datetime.now(timezone.utc),
            agent_traces=traces,
            report=report,
        )
        self._save_run(self.settings, run)
        return run

    def _run(
        self,
        input_summary: dict[str, Any],
        target_records: list[dict[str, Any]] | None = None,
        per_image_counts: dict[str, dict[str, int]] | None = None,
        georef_by_id: dict[str, GeoreferenceResponse] | None = None,
        cd_res: ChangeDetectionResponse | None = None,
        **_: Any,
    ) -> AgentExecutionContext:
        ctx = AgentExecutionContext()
        target_records = target_records or []
        per_image_counts = per_image_counts or {}
        georef_by_id = georef_by_id or {}

        ranked_areas: list[dict[str, Any]] = []

        for rec in target_records:
            img_id = rec["id"]
            counts = per_image_counts.get(
                img_id, {"person": 0, "vehicle": 0, "building": 0, "other": 0}
            )
            geo = georef_by_id.get(img_id)

            people = counts["person"]
            vehicles = counts["vehicle"]
            buildings = counts["building"]
            other = counts["other"]

            # Associate change detection if this image is the before or after image in the pair
            changed_regions = 0
            changed_pct = 0.0
            if cd_res and cd_res.can_compare and img_id in (
                cd_res.before_image_id,
                cd_res.after_image_id,
            ):
                changed_regions = cd_res.total_changed_regions
                changed_pct = cd_res.total_changed_area_pct

            # Multi-factor transparent scoring (never population alone)
            people_pts = min(people * 4.0, 28.0)
            building_pts = min(buildings * 6.0, 20.0)
            change_pts = min(changed_pct * 2.5, 22.0)
            access_pts = 10.0 if vehicles > 0 else 5.0

            georef_status = geo.georef_status if geo else "Not enough metadata"
            if georef_status == "Georeferenced":
                conf_pts = 15.0
            elif georef_status == "Approximate location only":
                conf_pts = 8.0
            else:
                conf_pts = 0.0

            score = round(people_pts + building_pts + change_pts + access_pts + conf_pts, 1)
            tier = "High" if score >= 50 else ("Medium" if score >= 25 else "Low")

            coords: tuple[float, float] | None = None
            if geo and geo.image_latitude is not None and geo.image_longitude is not None:
                coords = (geo.image_latitude, geo.image_longitude)
            elif geo and geo.map_context_latitude is not None and geo.map_context_longitude is not None:
                coords = (geo.map_context_latitude, geo.map_context_longitude)

            access_note = (
                f"{vehicles} vehicle(s) detected; road access context requires field verification."
                if vehicles > 0
                else "No vehicles detected; ground accessibility unknown without route/DEM data."
            )

            rationale = [
                f"People factor: +{people_pts:.1f} ({people} detected)",
                f"Buildings factor: +{building_pts:.1f} ({buildings} detected)",
                f"Observed change factor: +{change_pts:.1f} ({changed_pct}% area, {changed_regions} regions)",
                f"Accessibility/vehicle context: +{access_pts:.1f}",
                f"Geospatial confidence: +{conf_pts:.1f} ({georef_status})",
            ]

            if people > 0 and georef_status == "Not enough metadata":
                ctx.uncertainties.append(
                    f"Conflict/Gap in {rec['filename']}: {people} people detected, but location metadata is missing."
                )

            ranked_areas.append(
                {
                    "image_id": img_id,
                    "filename": rec["filename"],
                    "title": rec.get("title"),
                    "people_count": people,
                    "vehicle_count": vehicles,
                    "building_count": buildings,
                    "other_count": other,
                    "georef_status": georef_status,
                    "coordinates": coords,
                    "uncertainty_meters": geo.image_uncertainty_meters if geo else None,
                    "accessibility_note": access_note,
                    "changed_regions": changed_regions,
                    "changed_area_pct": changed_pct,
                    "priority_score": score,
                    "priority_tier": tier,
                    "priority_rationale": rationale,
                }
            )

        ranked_areas.sort(key=lambda a: a["priority_score"], reverse=True)
        ctx.output_summary = {
            "areas_ranked": len(ranked_areas),
            "top_area": ranked_areas[0]["filename"] if ranked_areas else None,
            "top_score": ranked_areas[0]["priority_score"] if ranked_areas else None,
        }
        ctx.payload = {"ranked_areas": ranked_areas}
        return ctx
