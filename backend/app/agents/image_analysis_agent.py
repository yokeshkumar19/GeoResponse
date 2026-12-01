from typing import Any

from app.agents.base import AgentExecutionContext, BaseAgent
from app.core.config import Settings
from app.schemas.detection import DetectionResponse
from app.services.georeferencing import _classify_category_group
from app.services.object_detection import (
    ObjectDetectionError,
    ObjectDetectionService,
)


class ImageAnalysisAgent(BaseAgent):
    """Runs existing YOLO ObjectDetectionService and summarizes people, vehicles, and buildings."""

    agent_id = "image-analysis-agent"
    agent_name = "Image Analysis Agent"
    responsibility = (
        "Retrieve YOLO object detections, summarize people/vehicles/buildings, "
        "and report confidence and detection limitations."
    )

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.detection_service = ObjectDetectionService(settings)

    def _run(
        self,
        input_summary: dict[str, Any],
        records: list[dict[str, Any]] | None = None,
        confidence_threshold: float = 0.25,
        **_: Any,
    ) -> AgentExecutionContext:
        ctx = AgentExecutionContext()
        records = records or []

        detections_by_id: dict[str, DetectionResponse] = {}
        totals = {"person": 0, "vehicle": 0, "building": 0, "other": 0}
        per_image_counts: dict[str, dict[str, int]] = {}
        avg_confs: list[float] = []

        for rec in records:
            img_id = rec["id"]
            img_path = self.settings.upload_dir / rec["stored_filename"]
            try:
                det_res = self.detection_service.detect_on_file(
                    image_id=img_id,
                    filename=rec["filename"],
                    image_path=img_path,
                    confidence_threshold=confidence_threshold,
                )
                detections_by_id[img_id] = det_res
                counts = {"person": 0, "vehicle": 0, "building": 0, "other": 0}
                for obj in det_res.detections:
                    grp = _classify_category_group(obj.label)
                    counts[grp] += 1
                    totals[grp] += 1
                    avg_confs.append(obj.confidence)
                per_image_counts[img_id] = counts
            except ObjectDetectionError as exc:
                ctx.errors.append(f"{rec['filename']}: {exc}")

        if not detections_by_id:
            ctx.errors.append("No images could be analyzed by the Object Detection service.")
            return ctx

        mean_conf = round(sum(avg_confs) / len(avg_confs), 3) if avg_confs else None
        ctx.uncertainties.append(
            "YOLO detects visible objects only (people, vehicles); standard COCO weights do not directly classify structural building damage."
        )
        if totals["building"] == 0:
            ctx.missing_information.append(
                "No buildings were explicitly labeled by standard COCO YOLO classes; building impact requires visual/human review or specialized segmentation."
            )

        ctx.output_summary = {
            "images_analyzed": len(detections_by_id),
            "confidence_threshold": confidence_threshold,
            "mean_detection_confidence": mean_conf,
            "totals_by_group": totals,
            "per_image_counts": per_image_counts,
        }
        ctx.payload = {
            "detections_by_id": detections_by_id,
            "per_image_counts": per_image_counts,
            "totals": totals,
        }
        return ctx
