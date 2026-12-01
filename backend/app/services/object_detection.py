from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any

import cv2

from app.core.config import Settings
from app.schemas.detection import (
    BoundingBox,
    DetectedObject,
    DetectionResponse,
)

try:
    from ultralytics import YOLO
except ImportError:  # pragma: no cover
    YOLO = None  # type: ignore[assignment]


class ObjectDetectionError(Exception):
    """Base error for object detection failures."""


class ModelLoadError(ObjectDetectionError):
    """Raised when the YOLO model cannot be loaded."""


class UnsupportedImageError(ObjectDetectionError):
    """Raised when OpenCV cannot decode the uploaded image."""


# BGR colors for OpenCV bounding boxes (restrained, high-contrast)
CLASS_COLORS_BGR: dict[str, tuple[int, int, int]] = {
    "person": (235, 160, 14),     # Sky blue
    "car": (129, 185, 16),        # Emerald
    "bus": (11, 158, 245),        # Amber
    "truck": (38, 38, 220),       # Crimson
    "motorcycle": (168, 130, 56), # Teal
    "bicycle": (180, 110, 90),    # Slate blue
}
DEFAULT_BOX_COLOR_BGR = (210, 130, 30)

DETECTION_DISCLAIMER = (
    "Object detection identifies visible objects only (e.g., people, vehicles); "
    "it does not confirm disaster damage or structural severity."
)


class ObjectDetectionService:
    """Runs local Ultralytics YOLO inference and OpenCV bounding-box annotation."""

    _model_lock = Lock()
    _model: Any = None
    _loaded_model_name: str | None = None

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _get_model(self) -> Any:
        if YOLO is None:
            raise ModelLoadError(
                "The ultralytics package is not installed in the backend environment."
            )

        model_name = self.settings.yolo_model_name
        with self._model_lock:
            if (
                ObjectDetectionService._model is not None
                and ObjectDetectionService._loaded_model_name == model_name
            ):
                return ObjectDetectionService._model

            try:
                model = YOLO(model_name)
                ObjectDetectionService._model = model
                ObjectDetectionService._loaded_model_name = model_name
                return model
            except Exception as exc:
                raise ModelLoadError(
                    f"Failed to load YOLO model '{model_name}': {exc}"
                ) from exc

    @staticmethod
    def _draw_annotations(
        image: Any,
        detections: list[DetectedObject],
    ) -> Any:
        annotated = image.copy()
        height, width = annotated.shape[:2]
        thickness = max(2, int(round(min(width, height) / 350)))
        font_scale = max(0.45, min(0.8, min(width, height) / 900))

        for det in detections:
            x1 = max(0, int(round(det.bbox.x1)))
            y1 = max(0, int(round(det.bbox.y1)))
            x2 = min(width - 1, int(round(det.bbox.x2)))
            y2 = min(height - 1, int(round(det.bbox.y2)))

            color = CLASS_COLORS_BGR.get(det.label.lower(), DEFAULT_BOX_COLOR_BGR)
            cv2.rectangle(annotated, (x1, y1), (x2, y2), color, thickness)

            text = f"{det.label} {det.confidence:.0%}"
            (text_w, text_h), baseline = cv2.getTextSize(
                text, cv2.FONT_HERSHEY_SIMPLEX, font_scale, max(1, thickness - 1)
            )
            label_top = max(0, y1 - text_h - baseline - 6)
            label_bottom = label_top + text_h + baseline + 6
            label_right = min(width - 1, x1 + text_w + 8)

            cv2.rectangle(
                annotated,
                (x1, label_top),
                (label_right, label_bottom),
                color,
                -1,
            )
            cv2.putText(
                annotated,
                text,
                (x1 + 4, label_bottom - baseline - 2),
                cv2.FONT_HERSHEY_SIMPLEX,
                font_scale,
                (255, 255, 255),
                max(1, thickness - 1),
                cv2.LINE_AA,
            )

        return annotated

    def detect_on_file(
        self,
        *,
        image_id: str,
        filename: str,
        image_path: Path,
        confidence_threshold: float,
    ) -> DetectionResponse:
        if not image_path.exists():
            raise UnsupportedImageError("Stored image file could not be found.")

        image = cv2.imread(str(image_path))
        if image is None or image.size == 0:
            raise UnsupportedImageError(
                f"Unsupported or unreadable image format for '{filename}'."
            )

        height, width = image.shape[:2]
        model = self._get_model()

        try:
            results = model.predict(
                source=image,
                conf=confidence_threshold,
                verbose=False,
            )
        except Exception as exc:
            raise ObjectDetectionError(f"YOLO inference failed: {exc}") from exc

        detections: list[DetectedObject] = []
        counts: Counter[str] = Counter()

        if results:
            result = results[0]
            names: dict[int, str] = result.names or {}
            boxes = result.boxes
            if boxes is not None:
                for box in boxes:
                    cls_id = int(box.cls[0].item())
                    conf = float(box.conf[0].item())
                    x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                    label = str(names.get(cls_id, f"class_{cls_id}"))

                    detections.append(
                        DetectedObject(
                            class_id=cls_id,
                            label=label,
                            confidence=round(conf, 4),
                            bbox=BoundingBox(
                                x1=round(x1, 1),
                                y1=round(y1, 1),
                                x2=round(x2, 1),
                                y2=round(y2, 1),
                            ),
                        )
                    )
                    counts[label] += 1

        annotated_image = self._draw_annotations(image, detections)
        self.settings.annotated_dir.mkdir(parents=True, exist_ok=True)
        annotated_path = self.settings.annotated_dir / f"{image_id}_annotated.jpg"
        saved = cv2.imwrite(str(annotated_path), annotated_image)
        if not saved:
            raise ObjectDetectionError("Failed to write annotated output image.")

        sorted_counts = dict(
            sorted(counts.items(), key=lambda item: (-item[1], item[0]))
        )

        return DetectionResponse(
            image_id=image_id,
            filename=filename,
            model_name=self.settings.yolo_model_name,
            confidence_threshold=round(confidence_threshold, 2),
            image_width=int(width),
            image_height=int(height),
            total_detections=len(detections),
            category_counts=sorted_counts,
            detections=detections,
            original_image_url=f"{self.settings.api_v1_prefix}/images/{image_id}/file",
            annotated_image_url=(
                f"{self.settings.api_v1_prefix}/detection/{image_id}/annotated"
                f"?t={int(datetime.now(timezone.utc).timestamp() * 1000)}"
            ),
            analyzed_at=datetime.now(timezone.utc),
            disclaimer=DETECTION_DISCLAIMER,
        )
