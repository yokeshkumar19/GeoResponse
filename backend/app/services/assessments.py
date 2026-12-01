from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any
import uuid

from app.core.config import Settings
from app.schemas.assessments import (
    AssessmentCreateRequest,
    AssessmentRecord,
    AssessmentStatus,
    PriorityTier,
)
from app.services.change_detection import ChangeDetectionService
from app.services.georeferencing import GeoreferencingService, _classify_category_group
from app.services.object_detection import ObjectDetectionService


class AssessmentNotFoundError(Exception):
    """Raised when an assessment record does not exist."""


class AssessmentService:
    """Manages persistent disaster assessment records reusing existing AI/GIS services."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.detection_service = ObjectDetectionService(settings)
        self.georef_service = GeoreferencingService()
        self.cd_service = ChangeDetectionService(settings)

    def _store_path(self) -> Path:
        return self.settings.upload_dir / "assessments.json"

    def _load_all(self) -> list[AssessmentRecord]:
        path = self._store_path()
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(raw, list):
                return []
            return [AssessmentRecord.model_validate(item) for item in raw]
        except Exception:
            return []

    def _save_all(self, records: list[AssessmentRecord]) -> None:
        self.settings.upload_dir.mkdir(parents=True, exist_ok=True)
        path = self._store_path()
        path.write_text(
            json.dumps([r.model_dump(mode="json") for r in records], indent=2),
            encoding="utf-8",
        )

    def list_assessments(
        self,
        *,
        search: str | None = None,
        status: AssessmentStatus | None = None,
        priority: PriorityTier | None = None,
        sort_by: str = "submitted_at",
        sort_order: str = "desc",
    ) -> list[AssessmentRecord]:
        items = self._load_all()

        if search and search.strip():
            q = search.strip().lower()
            items = [
                a
                for a in items
                if q in a.assessment_id.lower()
                or q in a.filename.lower()
                or (a.title and q in a.title.lower())
                or q in a.location_label.lower()
            ]

        if status:
            items = [a for a in items if a.status == status]

        if priority:
            items = [a for a in items if a.priority_tier == priority]

        reverse = sort_order.lower() != "asc"
        if sort_by == "priority_score":
            items.sort(key=lambda a: a.priority_score, reverse=reverse)
        else:
            items.sort(key=lambda a: a.submitted_at, reverse=reverse)

        return items

    def get_assessment(self, assessment_id: str) -> AssessmentRecord:
        items = self._load_all()
        match = next((a for a in items if a.assessment_id == assessment_id), None)
        if not match:
            raise AssessmentNotFoundError(f"Assessment '{assessment_id}' not found.")
        return match

    def create_assessment(
        self,
        *,
        req: AssessmentCreateRequest,
        image_record: dict[str, Any],
        before_record: dict[str, Any] | None = None,
        after_record: dict[str, Any] | None = None,
    ) -> AssessmentRecord:
        img_id = image_record["id"]
        img_path = self.settings.upload_dir / image_record["stored_filename"]

        detection = self.detection_service.detect_on_file(
            image_id=img_id,
            filename=image_record["filename"],
            image_path=img_path,
            confidence_threshold=req.confidence_threshold,
        )

        georef = self.georef_service.georeference_image(
            image_id=img_id,
            filename=image_record["filename"],
            image_path=img_path,
            map_context_lat=image_record.get("latitude"),
            map_context_lng=image_record.get("longitude"),
            detection=detection,
        )

        cd_summary: str | None = None
        changed_regions = 0
        changed_pct = 0.0
        overlay_url: str | None = None

        if before_record and after_record:
            cd_res = self.cd_service.detect_changes(
                before_record=before_record,
                after_record=after_record,
                sensitivity=0.5,
            )
            if cd_res.can_compare:
                changed_regions = cd_res.total_changed_regions
                changed_pct = cd_res.total_changed_area_pct
                overlay_url = cd_res.overlay_image_url
                cd_summary = (
                    f"{cd_res.total_changed_regions} changed region(s) "
                    f"({cd_res.total_changed_area_pct}% overlap) between "
                    f"{cd_res.before_filename} and {cd_res.after_filename}."
                )
            else:
                cd_summary = f"Comparison inconclusive: {cd_res.alignment_message}"

        group_counts = {"person": 0, "vehicle": 0, "building": 0, "other": 0}
        for obj in detection.detections:
            group_counts[_classify_category_group(obj.label)] += 1

        people_pts = min(group_counts["person"] * 4.0, 28.0)
        building_pts = min(group_counts["building"] * 6.0, 20.0)
        change_pts = min(changed_pct * 2.5, 22.0)
        access_pts = 10.0 if group_counts["vehicle"] > 0 else 5.0
        conf_pts = (
            15.0
            if georef.georef_status == "Georeferenced"
            else (8.0 if georef.georef_status == "Approximate location only" else 0.0)
        )
        priority_score = round(
            people_pts + building_pts + change_pts + access_pts + conf_pts, 1
        )
        priority_tier: PriorityTier = (
            "High"
            if priority_score >= 50
            else ("Medium" if priority_score >= 25 else "Low")
        )

        explanation = [
            f"Detected people: {group_counts['person']} (+{people_pts:.1f} pts)",
            f"Detected buildings: {group_counts['building']} (+{building_pts:.1f} pts)",
            f"Observed visual change: {changed_pct}% across {changed_regions} region(s) (+{change_pts:.1f} pts)",
            f"Vehicle/access context: {group_counts['vehicle']} vehicle(s) (+{access_pts:.1f} pts)",
            f"Geospatial confidence: {georef.georef_status} (+{conf_pts:.1f} pts)",
        ]

        lat: float | None = None
        lng: float | None = None
        if georef.image_latitude is not None and georef.image_longitude is not None:
            lat, lng = georef.image_latitude, georef.image_longitude
            unc_text = (
                f" (±{georef.image_uncertainty_meters} m)"
                if georef.image_uncertainty_meters is not None
                else ""
            )
            loc_label = f"EXIF GPS: {lat:.5f}, {lng:.5f}{unc_text}"
        elif (
            georef.map_context_latitude is not None
            and georef.map_context_longitude is not None
        ):
            lat, lng = georef.map_context_latitude, georef.map_context_longitude
            loc_label = f"Map Context: {lat:.5f}, {lng:.5f}"
        else:
            loc_label = "Location unavailable"

        now = datetime.now(timezone.utc)
        record = AssessmentRecord(
            assessment_id=f"ASM-{uuid.uuid4().hex[:6].upper()}",
            image_id=img_id,
            filename=image_record["filename"],
            title=image_record.get("title"),
            submitted_at=now,
            updated_at=now,
            status="Pending",
            priority_tier=priority_tier,
            priority_score=priority_score,
            priority_explanation=explanation,
            location_label=loc_label,
            georef_status=georef.georef_status,
            latitude=lat,
            longitude=lng,
            uncertainty_meters=georef.image_uncertainty_meters,
            detected_objects_counts=detection.category_counts,
            total_detections=detection.total_detections,
            change_detection_summary=cd_summary,
            changed_regions_count=changed_regions,
            changed_area_pct=changed_pct,
            original_image_url=detection.original_image_url,
            annotated_image_url=detection.annotated_image_url,
            overlay_image_url=overlay_url,
            reviewer_notes=req.reviewer_notes.strip()
            if req.reviewer_notes and req.reviewer_notes.strip()
            else None,
        )

        all_records = self._load_all()
        all_records.insert(0, record)
        self._save_all(all_records)
        return record

    def update_status(
        self,
        *,
        assessment_id: str,
        status: AssessmentStatus,
        reviewer_notes: str | None = None,
    ) -> AssessmentRecord:
        all_records = self._load_all()
        for idx, rec in enumerate(all_records):
            if rec.assessment_id == assessment_id:
                updated = rec.model_copy(
                    update={
                        "status": status,
                        "updated_at": datetime.now(timezone.utc),
                        "reviewer_notes": (
                            reviewer_notes.strip()
                            if reviewer_notes is not None
                            else rec.reviewer_notes
                        ),
                    }
                )
                all_records[idx] = updated
                self._save_all(all_records)
                return updated
        raise AssessmentNotFoundError(f"Assessment '{assessment_id}' not found.")

    def delete_assessment(self, assessment_id: str) -> None:
        all_records = self._load_all()
        remaining = [a for a in all_records if a.assessment_id != assessment_id]
        if len(remaining) == len(all_records):
            raise AssessmentNotFoundError(f"Assessment '{assessment_id}' not found.")
        self._save_all(remaining)
