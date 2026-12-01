from datetime import datetime, timezone
import math
from pathlib import Path
import re
from typing import Any

from PIL import ExifTags, Image
from pyproj import Geod

from app.schemas.detection import DetectionResponse
from app.schemas.georeferencing import (
    CameraMetadata,
    ExifExtractionResult,
    GeoreferencedObject,
    GeoreferenceResponse,
    GeorefDisplayStatus,
    GeorefTier,
    ObjectCategoryGroup,
)

# Standard 35mm full-frame sensor width in mm (used when FocalLengthIn35mmFilm is known)
FULL_FRAME_WIDTH_MM = 36.0
_WGS84_GEOD = Geod(ellps="WGS84")

VEHICLE_LABELS = {
    "car",
    "bus",
    "truck",
    "motorcycle",
    "bicycle",
    "train",
    "boat",
    "airplane",
}
BUILDING_LABELS = {"building", "house", "structure", "bridge"}


def _classify_category_group(label: str) -> ObjectCategoryGroup:
    norm = label.strip().lower()
    if norm == "person":
        return "person"
    if norm in VEHICLE_LABELS:
        return "vehicle"
    if norm in BUILDING_LABELS:
        return "building"
    return "other"


def _to_float(value: Any) -> float | None:
    if value is None:
        return None
    try:
        if hasattr(value, "numerator") and hasattr(value, "denominator"):
            if value.denominator == 0:
                return None
            return float(value.numerator) / float(value.denominator)
        if isinstance(value, tuple) and len(value) == 2:
            num, den = value
            if den == 0:
                return None
            return float(num) / float(den)
        return float(value)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def _dms_to_decimal(dms: Any, ref: str | None) -> float | None:
    if not dms or not isinstance(dms, (list, tuple)) or len(dms) != 3:
        return None
    deg = _to_float(dms[0])
    minutes = _to_float(dms[1])
    sec = _to_float(dms[2])
    if deg is None or minutes is None or sec is None:
        return None
    decimal = deg + (minutes / 60.0) + (sec / 3600.0)
    if ref and str(ref).upper() in ("S", "W"):
        decimal = -decimal
    return round(decimal, 7)


def _extract_xmp_float(raw_bytes: bytes, attr_name: str) -> float | None:
    """Extract numeric XMP attribute or element used by DJI and other drone platforms."""
    text = raw_bytes.decode("latin-1", errors="ignore")
    attr_pattern = re.compile(
        rf"(?:[A-Za-z0-9_-]+:)?{re.escape(attr_name)}\s*=\s*[\"']([+-]?\d+(?:\.\d+)?)[\"']",
        re.IGNORECASE,
    )
    match = attr_pattern.search(text)
    if match:
        return _to_float(match.group(1))

    elem_pattern = re.compile(
        rf"<(?:[A-Za-z0-9_-]+:)?{re.escape(attr_name)}>\s*([+-]?\d+(?:\.\d+)?)\s*</",
        re.IGNORECASE,
    )
    elem_match = elem_pattern.search(text)
    if elem_match:
        return _to_float(elem_match.group(1))
    return None


class GeoreferencingService:
    """Extracts EXIF/XMP camera metadata and projects detected objects when valid."""

    @staticmethod
    def extract_metadata(image_path: Path) -> ExifExtractionResult:
        raw_bytes = image_path.read_bytes()
        exif_lat: float | None = None
        exif_lon: float | None = None

        make: str | None = None
        model: str | None = None
        focal_mm: float | None = None
        focal_35mm: float | None = None
        gps_alt: float | None = None
        width_px: int | None = None
        height_px: int | None = None

        with Image.open(image_path) as img:
            width_px, height_px = img.size
            exif_data = img.getexif()

            if exif_data:
                tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif_data.items()}
                make = str(tag_map["Make"]).strip() if tag_map.get("Make") else None
                model = str(tag_map["Model"]).strip() if tag_map.get("Model") else None

                exif_ifd: dict[str, Any] = {}
                try:
                    exif_ifd_raw = exif_data.get_ifd(ExifTags.IFD.Exif)
                    exif_ifd = {
                        ExifTags.TAGS.get(k, k): v for k, v in exif_ifd_raw.items()
                    }
                except Exception:
                    exif_ifd = {}

                focal_mm = _to_float(
                    exif_ifd.get("FocalLength") or tag_map.get("FocalLength")
                )
                focal_35mm = _to_float(
                    exif_ifd.get("FocalLengthIn35mmFilm")
                    or tag_map.get("FocalLengthIn35mmFilm")
                )

                gps_ifd: dict[str, Any] = {}
                try:
                    gps_ifd_raw = exif_data.get_ifd(ExifTags.IFD.GPSInfo)
                    gps_ifd = {
                        ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd_raw.items()
                    }
                except Exception:
                    gps_ifd = {}

                if gps_ifd:
                    lat_val = _dms_to_decimal(
                        gps_ifd.get("GPSLatitude"), gps_ifd.get("GPSLatitudeRef")
                    )
                    lon_val = _dms_to_decimal(
                        gps_ifd.get("GPSLongitude"), gps_ifd.get("GPSLongitudeRef")
                    )
                    if lat_val is not None and lon_val is not None:
                        if -90.0 <= lat_val <= 90.0 and -180.0 <= lon_val <= 180.0:
                            exif_lat = lat_val
                            exif_lon = lon_val

                    alt_val = _to_float(gps_ifd.get("GPSAltitude"))
                    if alt_val is not None:
                        alt_ref = gps_ifd.get("GPSAltitudeRef")
                        if alt_ref in (1, b"\x01"):
                            alt_val = -alt_val
                        gps_alt = round(alt_val, 2)

        rel_alt = _extract_xmp_float(raw_bytes, "RelativeAltitude")
        abs_alt = _extract_xmp_float(raw_bytes, "AbsoluteAltitude")
        if gps_alt is None and abs_alt is not None:
            gps_alt = round(abs_alt, 2)

        gimbal_pitch = _extract_xmp_float(raw_bytes, "GimbalPitchDegree")
        gimbal_yaw = _extract_xmp_float(raw_bytes, "GimbalYawDegree")
        gimbal_roll = _extract_xmp_float(raw_bytes, "GimbalRollDegree")
        flight_yaw = _extract_xmp_float(raw_bytes, "FlightYawDegree")

        camera = CameraMetadata(
            make=make,
            model=model,
            focal_length_mm=round(focal_mm, 2) if focal_mm is not None else None,
            focal_length_35mm=round(focal_35mm, 1) if focal_35mm is not None else None,
            image_width_px=width_px,
            image_height_px=height_px,
            gps_altitude_m=gps_alt,
            relative_altitude_m=round(rel_alt, 2) if rel_alt is not None else None,
            gimbal_pitch_deg=round(gimbal_pitch, 2) if gimbal_pitch is not None else None,
            gimbal_yaw_deg=round(gimbal_yaw, 2) if gimbal_yaw is not None else None,
            gimbal_roll_deg=round(gimbal_roll, 2) if gimbal_roll is not None else None,
            flight_yaw_deg=round(flight_yaw, 2) if flight_yaw is not None else None,
        )

        missing: list[str] = []
        if exif_lat is None or exif_lon is None:
            missing.append("EXIF GPS coordinates (GPSLatitude / GPSLongitude)")
        if camera.relative_altitude_m is None:
            missing.append("Above-ground altitude (XMP RelativeAltitude)")
        if camera.focal_length_35mm is None and camera.focal_length_mm is None:
            missing.append("Camera focal length (FocalLengthIn35mmFilm / FocalLength)")
        elif camera.focal_length_35mm is None:
            missing.append("35mm-equivalent focal length or camera sensor width")
        if camera.gimbal_pitch_deg is None:
            missing.append("Gimbal pitch orientation (GimbalPitchDegree)")
        if camera.gimbal_yaw_deg is None and camera.flight_yaw_deg is None:
            missing.append("Camera/flight heading (GimbalYawDegree / FlightYawDegree)")

        return ExifExtractionResult(
            has_exif_gps=exif_lat is not None and exif_lon is not None,
            exif_latitude=exif_lat,
            exif_longitude=exif_lon,
            camera=camera,
            missing_fields=missing,
        )

    @staticmethod
    def _geodesic_offset(
        lat_deg: float,
        lon_deg: float,
        east_m: float,
        north_m: float,
    ) -> tuple[float, float]:
        """Project local (east, north) meter offsets onto WGS-84 using pyproj.Geod."""
        distance_m = math.hypot(east_m, north_m)
        if distance_m < 1e-6:
            return round(lat_deg, 7), round(lon_deg, 7)
        azimuth_deg = math.degrees(math.atan2(east_m, north_m))
        dest_lon, dest_lat, _ = _WGS84_GEOD.fwd(
            lon_deg, lat_deg, azimuth_deg, distance_m
        )
        return round(float(dest_lat), 7), round(float(dest_lon), 7)

    def georeference_image(
        self,
        *,
        image_id: str,
        filename: str,
        image_path: Path,
        map_context_lat: float | None,
        map_context_lng: float | None,
        detection: DetectionResponse | None,
    ) -> GeoreferenceResponse:
        exif = self.extract_metadata(image_path)
        cam = exif.camera
        notes: list[str] = []

        effective_focal_35mm = cam.focal_length_35mm
        if effective_focal_35mm is None and cam.focal_length_mm is not None:
            notes.append(
                "Physical focal length is present, but sensor width is unknown; "
                "35mm-equivalent focal length or camera calibration is required for ground footprint projection."
            )

        is_near_nadir = (
            cam.gimbal_pitch_deg is not None and -95.0 <= cam.gimbal_pitch_deg <= -70.0
        )
        if cam.gimbal_pitch_deg is not None and not is_near_nadir:
            notes.append(
                f"Oblique camera pitch ({cam.gimbal_pitch_deg}°) detected. "
                "Oblique georeferencing requires a Digital Elevation Model (DEM) and 3D ray-terrain intersection."
            )

        can_project = (
            exif.has_exif_gps
            and cam.relative_altitude_m is not None
            and cam.relative_altitude_m > 1.0
            and effective_focal_35mm is not None
            and effective_focal_35mm > 0
            and cam.image_width_px is not None
            and cam.image_height_px is not None
            and (is_near_nadir or cam.gimbal_pitch_deg is None)
        )

        objects: list[GeoreferencedObject] = []

        if can_project and exif.exif_latitude is not None and exif.exif_longitude is not None:
            method_name = "Drone EXIF + Flat-Terrain Pin-Hole Projection (pyproj WGS84)"
            alt_m = cam.relative_altitude_m or 0.0
            w_px = cam.image_width_px or 1
            h_px = cam.image_height_px or 1

            footprint_w_m = round((FULL_FRAME_WIDTH_MM / effective_focal_35mm) * alt_m, 2)
            footprint_h_m = round(footprint_w_m * (h_px / w_px), 2)
            gsd_m = footprint_w_m / w_px
            gsd_cm = round(gsd_m * 100.0, 2)

            yaw_deg = (
                cam.gimbal_yaw_deg
                if cam.gimbal_yaw_deg is not None
                else (cam.flight_yaw_deg if cam.flight_yaw_deg is not None else 0.0)
            )
            has_yaw = cam.gimbal_yaw_deg is not None or cam.flight_yaw_deg is not None

            base_uncertainty = 12.0 + (0.08 * alt_m)
            if not has_yaw:
                base_uncertainty += max(footprint_w_m, footprint_h_m) * 0.35
                notes.append(
                    "Camera yaw/heading is missing; North-up orientation was assumed, increasing positional uncertainty."
                )
            if cam.gimbal_pitch_deg is None:
                base_uncertainty += 0.15 * alt_m
                notes.append(
                    "Gimbal pitch angle is missing; nadir orientation was assumed. Camera calibration and IMU pitch improve accuracy."
                )
            notes.append(
                "Flat-terrain projection used (no DEM/DSM). Sloped terrain, lens distortion, and GPS drift require Ground Control Points (GCPs) to validate accuracy."
            )

            img_uncertainty = round(base_uncertainty, 1)
            yaw_rad = math.radians(yaw_deg)

            if detection:
                for idx, det in enumerate(detection.detections, start=1):
                    cx = (det.bbox.x1 + det.bbox.x2) / 2.0
                    cy = (det.bbox.y1 + det.bbox.y2) / 2.0

                    dx_m = (cx - (w_px / 2.0)) * gsd_m
                    dy_m = ((h_px / 2.0) - cy) * gsd_m

                    east_m = dx_m * math.cos(yaw_rad) + dy_m * math.sin(yaw_rad)
                    north_m = -dx_m * math.sin(yaw_rad) + dy_m * math.cos(yaw_rad)

                    obj_lat, obj_lon = self._geodesic_offset(
                        exif.exif_latitude, exif.exif_longitude, east_m, north_m
                    )
                    objects.append(
                        GeoreferencedObject(
                            object_index=idx,
                            label=det.label,
                            category_group=_classify_category_group(det.label),
                            confidence=det.confidence,
                            bbox=det.bbox,
                            bbox_center_px=(round(cx, 1), round(cy, 1)),
                            latitude=obj_lat,
                            longitude=obj_lon,
                            location_tier="drone_projected",
                            georef_status="Georeferenced",
                            georeferencing_method=method_name,
                            uncertainty_meters=img_uncertainty,
                            is_projected=True,
                            note="Projected via pyproj WGS84 from drone EXIF GPS, relative altitude, and focal length (unvalidated flat-ground estimate).",
                            failure_reasons=[],
                        )
                    )

            return GeoreferenceResponse(
                image_id=image_id,
                filename=filename,
                status="drone_projected",
                georef_status="Georeferenced",
                status_label="Georeferenced (Drone EXIF + Camera Projection)",
                georeferencing_method=method_name,
                image_latitude=exif.exif_latitude,
                image_longitude=exif.exif_longitude,
                image_uncertainty_meters=img_uncertainty,
                map_context_latitude=map_context_lat,
                map_context_longitude=map_context_lng,
                exif=exif,
                gsd_cm_per_px=gsd_cm,
                footprint_width_m=footprint_w_m,
                footprint_height_m=footprint_h_m,
                objects=objects,
                calibration_and_terrain_notes=notes,
                analyzed_at=datetime.now(timezone.utc),
            )

        # Build explicit failure reasons for why objects could not be projected
        failure_reasons: list[str] = []
        if not exif.has_exif_gps:
            failure_reasons.append("Missing EXIF GPS coordinates in image.")
        if cam.relative_altitude_m is None or cam.relative_altitude_m <= 1.0:
            failure_reasons.append("Missing above-ground altitude (XMP RelativeAltitude > 1 m).")
        if effective_focal_35mm is None:
            failure_reasons.append("Missing 35mm-equivalent focal length or camera sensor calibration.")
        if cam.gimbal_pitch_deg is not None and not is_near_nadir:
            failure_reasons.append(
                f"Oblique gimbal pitch ({cam.gimbal_pitch_deg}°) requires a Digital Elevation Model (DEM)."
            )

        if exif.has_exif_gps and exif.exif_latitude is not None and exif.exif_longitude is not None:
            method_name = "EXIF GPS Camera Anchor Only (No Object Projection)"
            display_status: GeorefDisplayStatus = "Approximate location only"
            notes.append(
                "EXIF GPS is present, but per-object ground projection requires above-ground altitude, "
                "35mm-equivalent focal length, gimbal orientation, and terrain/DEM data."
            )
            notes.append(
                "Detected objects are NOT assumed to lie at the exact image center."
            )
            if detection:
                for idx, det in enumerate(detection.detections, start=1):
                    cx = (det.bbox.x1 + det.bbox.x2) / 2.0
                    cy = (det.bbox.y1 + det.bbox.y2) / 2.0
                    objects.append(
                        GeoreferencedObject(
                            object_index=idx,
                            label=det.label,
                            category_group=_classify_category_group(det.label),
                            confidence=det.confidence,
                            bbox=det.bbox,
                            bbox_center_px=(round(cx, 1), round(cy, 1)),
                            latitude=None,
                            longitude=None,
                            location_tier="exif_gps_only",
                            georef_status=display_status,
                            georeferencing_method=method_name,
                            uncertainty_meters=None,
                            is_projected=False,
                            note="Camera GPS known from EXIF, but object position cannot be projected.",
                            failure_reasons=failure_reasons,
                        )
                    )

            return GeoreferenceResponse(
                image_id=image_id,
                filename=filename,
                status="exif_gps_only",
                georef_status=display_status,
                status_label="Approximate location only (Image EXIF GPS, Objects Not Projected)",
                georeferencing_method=method_name,
                image_latitude=exif.exif_latitude,
                image_longitude=exif.exif_longitude,
                image_uncertainty_meters=15.0,
                map_context_latitude=map_context_lat,
                map_context_longitude=map_context_lng,
                exif=exif,
                objects=objects,
                calibration_and_terrain_notes=notes,
                analyzed_at=datetime.now(timezone.utc),
            )

        if map_context_lat is not None and map_context_lng is not None:
            method_name = "User-Selected Map Boundary Context Only"
            display_status = "Approximate location only"
            notes.append(
                "No EXIF GPS found in image. Using the user-selected Leaflet map boundary as approximate context only."
            )
            notes.append(
                "Detected objects are not assigned exact coordinates because camera GPS, altitude, calibration, and terrain data are unavailable."
            )
            if detection:
                for idx, det in enumerate(detection.detections, start=1):
                    cx = (det.bbox.x1 + det.bbox.x2) / 2.0
                    cy = (det.bbox.y1 + det.bbox.y2) / 2.0
                    objects.append(
                        GeoreferencedObject(
                            object_index=idx,
                            label=det.label,
                            category_group=_classify_category_group(det.label),
                            confidence=det.confidence,
                            bbox=det.bbox,
                            bbox_center_px=(round(cx, 1), round(cy, 1)),
                            latitude=None,
                            longitude=None,
                            location_tier="approximate_map_context",
                            georef_status=display_status,
                            georeferencing_method=method_name,
                            uncertainty_meters=None,
                            is_projected=False,
                            note="Associated with user-selected boundary context only (not georeferenced).",
                            failure_reasons=failure_reasons,
                        )
                    )

            return GeoreferenceResponse(
                image_id=image_id,
                filename=filename,
                status="approximate_map_context",
                georef_status=display_status,
                status_label="Approximate location only (User-Selected Boundary, No EXIF GPS)",
                georeferencing_method=method_name,
                image_latitude=None,
                image_longitude=None,
                image_uncertainty_meters=None,
                map_context_latitude=map_context_lat,
                map_context_longitude=map_context_lng,
                exif=exif,
                objects=objects,
                calibration_and_terrain_notes=notes,
                analyzed_at=datetime.now(timezone.utc),
            )

        method_name = "None (Insufficient Metadata)"
        display_status = "Not enough metadata"
        notes.append(
            "Image contains no EXIF GPS and no approximate boundary was selected on the map."
        )
        notes.append(
            "To enable georeferencing, upload EXIF-tagged drone imagery (with altitude and focal length) or select an approximate boundary on the map."
        )
        if detection:
            for idx, det in enumerate(detection.detections, start=1):
                cx = (det.bbox.x1 + det.bbox.x2) / 2.0
                cy = (det.bbox.y1 + det.bbox.y2) / 2.0
                objects.append(
                    GeoreferencedObject(
                        object_index=idx,
                        label=det.label,
                        category_group=_classify_category_group(det.label),
                        confidence=det.confidence,
                        bbox=det.bbox,
                        bbox_center_px=(round(cx, 1), round(cy, 1)),
                        latitude=None,
                        longitude=None,
                        location_tier="ungeoreferenced",
                        georef_status=display_status,
                        georeferencing_method=method_name,
                        uncertainty_meters=None,
                        is_projected=False,
                        note="No geographic coordinates available.",
                        failure_reasons=failure_reasons,
                    )
                )

        return GeoreferenceResponse(
            image_id=image_id,
            filename=filename,
            status="ungeoreferenced",
            georef_status=display_status,
            status_label="Not enough metadata (Missing EXIF GPS & Map Boundary)",
            georeferencing_method=method_name,
            exif=exif,
            objects=objects,
            calibration_and_terrain_notes=notes,
            analyzed_at=datetime.now(timezone.utc),
        )
