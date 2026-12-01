from typing import Any

from app.agents.base import AgentExecutionContext, BaseAgent
from app.core.config import Settings
from app.schemas.detection import DetectionResponse
from app.schemas.georeferencing import GeoreferenceResponse
from app.services.georeferencing import GeoreferencingService


class GeospatialAgent(BaseAgent):
    """Uses existing GeoreferencingService to resolve coordinates, accessibility, and uncertainty."""

    agent_id = "geospatial-agent"
    agent_name = "Geospatial Agent"
    responsibility = (
        "Extract EXIF/map coordinates, identify affected locations where available, "
        "and report missing or uncertain location information."
    )

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.georef_service = GeoreferencingService()

    def _run(
        self,
        input_summary: dict[str, Any],
        records: list[dict[str, Any]] | None = None,
        detections_by_id: dict[str, DetectionResponse] | None = None,
        **_: Any,
    ) -> AgentExecutionContext:
        ctx = AgentExecutionContext()
        records = records or []
        detections_by_id = detections_by_id or {}

        georef_by_id: dict[str, GeoreferenceResponse] = {}
        status_counts: dict[str, int] = {}

        for rec in records:
            img_id = rec["id"]
            img_path = self.settings.upload_dir / rec["stored_filename"]
            res = self.georef_service.georeference_image(
                image_id=img_id,
                filename=rec["filename"],
                image_path=img_path,
                map_context_lat=rec.get("latitude"),
                map_context_lng=rec.get("longitude"),
                detection=detections_by_id.get(img_id),
            )
            georef_by_id[img_id] = res
            status_counts[res.georef_status] = status_counts.get(res.georef_status, 0) + 1

            if res.georef_status == "Not enough metadata":
                ctx.missing_information.append(
                    f"{rec['filename']}: Neither EXIF GPS nor map boundary context is available."
                )
            elif res.georef_status == "Approximate location only":
                ctx.uncertainties.append(
                    f"{rec['filename']}: Only approximate location available ({res.georeferencing_method}); individual objects are not projected."
                )
            elif res.image_uncertainty_meters is not None:
                ctx.uncertainties.append(
                    f"{rec['filename']}: Projected coordinates carry ±{res.image_uncertainty_meters} m unvalidated flat-terrain uncertainty."
                )

        ctx.output_summary = {
            "images_georeferenced": len(georef_by_id),
            "status_breakdown": status_counts,
        }
        ctx.payload = georef_by_id
        return ctx
