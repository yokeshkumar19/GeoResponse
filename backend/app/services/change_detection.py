from datetime import datetime, timezone
import math
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import ExifTags, Image
from pyproj import Geod

from app.core.config import Settings
from app.schemas.change_detection import (
    ChangedRegion,
    ChangeDetectionResponse,
    OverlapStatus,
)
from app.schemas.detection import BoundingBox
from app.services.georeferencing import FULL_FRAME_WIDTH_MM, GeoreferencingService
from app.services.object_detection import UnsupportedImageError

_WGS84_GEOD = Geod(ellps="WGS84")
MAX_OVERLAP_DISTANCE_M = 1000.0


def _extract_capture_date(image_path: Path, uploaded_at: str | None) -> tuple[str | None, str]:
    """Read EXIF DateTimeOriginal/DateTime, falling back to upload timestamp."""
    try:
        with Image.open(image_path) as img:
            exif_data = img.getexif()
            if exif_data:
                exif_ifd = {}
                try:
                    exif_ifd = {
                        ExifTags.TAGS.get(k, k): v
                        for k, v in exif_data.get_ifd(ExifTags.IFD.Exif).items()
                    }
                except Exception:
                    exif_ifd = {}
                tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif_data.items()}
                raw_dt = (
                    exif_ifd.get("DateTimeOriginal")
                    or exif_ifd.get("DateTimeDigitized")
                    or tag_map.get("DateTime")
                )
                if raw_dt:
                    cleaned = str(raw_dt).strip()
                    try:
                        parsed = datetime.strptime(cleaned, "%Y:%m:%d %H:%M:%S")
                        return parsed.replace(tzinfo=timezone.utc).isoformat(), "EXIF DateTimeOriginal"
                    except ValueError:
                        return cleaned, "EXIF DateTime"
    except Exception:
        pass

    if uploaded_at:
        return uploaded_at, "Upload Timestamp (no EXIF capture date)"
    return None, "Unavailable"


def _clahe_luminance(bgr_image: np.ndarray) -> np.ndarray:
    """Normalize lighting differences using CLAHE on the LAB luminance channel."""
    lab = cv2.cvtColor(bgr_image, cv2.COLOR_BGR2LAB)
    l_chan, _, _ = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    return clahe.apply(l_chan)


class ChangeDetectionService:
    """Aligns before/after imagery with OpenCV and extracts changed regions."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.georef_service = GeoreferencingService()

    @staticmethod
    def _check_geographic_overlap(
        before_lat: float | None,
        before_lng: float | None,
        after_lat: float | None,
        after_lng: float | None,
    ) -> tuple[OverlapStatus, float | None, str]:
        if (
            before_lat is None
            or before_lng is None
            or after_lat is None
            or after_lng is None
        ):
            return (
                "unverified",
                None,
                "Geographic overlap could not be verified because one or both images lack GPS/map coordinates.",
            )

        _, _, dist_m = _WGS84_GEOD.inv(before_lng, before_lat, after_lng, after_lat)
        dist_m = round(float(dist_m), 1)
        if dist_m > MAX_OVERLAP_DISTANCE_M:
            return (
                "mismatch",
                dist_m,
                f"Images are {dist_m} m apart (> {int(MAX_OVERLAP_DISTANCE_M)} m) and likely cover different areas.",
            )

        return (
            "verified_overlap",
            dist_m,
            f"Coordinates are {dist_m} m apart (within {int(MAX_OVERLAP_DISTANCE_M)} m overlap threshold).",
        )

    def detect_changes(
        self,
        *,
        before_record: dict[str, Any],
        after_record: dict[str, Any],
        sensitivity: float,
    ) -> ChangeDetectionResponse:
        before_id = before_record["id"]
        after_id = after_record["id"]
        before_path = self.settings.upload_dir / before_record["stored_filename"]
        after_path = self.settings.upload_dir / after_record["stored_filename"]

        if not before_path.exists():
            raise UnsupportedImageError("BEFORE image file is missing on disk.")
        if not after_path.exists():
            raise UnsupportedImageError("AFTER image file is missing on disk.")

        before_bgr = cv2.imread(str(before_path))
        after_bgr = cv2.imread(str(after_path))
        if before_bgr is None or before_bgr.size == 0:
            raise UnsupportedImageError(
                f"Unsupported or unreadable BEFORE image '{before_record['filename']}'."
            )
        if after_bgr is None or after_bgr.size == 0:
            raise UnsupportedImageError(
                f"Unsupported or unreadable AFTER image '{after_record['filename']}'."
            )

        before_date, before_date_src = _extract_capture_date(
            before_path, before_record.get("uploaded_at")
        )
        after_date, after_date_src = _extract_capture_date(
            after_path, after_record.get("uploaded_at")
        )

        # Extract EXIF GPS (preferred) or map context for overlap verification
        before_exif = self.georef_service.extract_metadata(before_path)
        after_exif = self.georef_service.extract_metadata(after_path)

        b_lat = before_exif.exif_latitude if before_exif.has_exif_gps else before_record.get("latitude")
        b_lng = before_exif.exif_longitude if before_exif.has_exif_gps else before_record.get("longitude")
        a_lat = after_exif.exif_latitude if after_exif.has_exif_gps else after_record.get("latitude")
        a_lng = after_exif.exif_longitude if after_exif.has_exif_gps else after_record.get("longitude")

        overlap_status, overlap_dist_m, overlap_msg = self._check_geographic_overlap(
            b_lat, b_lng, a_lat, a_lng
        )

        limitations = [
            "Visual change detection identifies pixel/structural differences only; it does not confirm disaster damage.",
            "Shadows, seasonal vegetation, sun angle, and moving vehicles can appear as changed regions.",
        ]

        before_url = f"{self.settings.api_v1_prefix}/images/{before_id}/file"
        after_url = f"{self.settings.api_v1_prefix}/images/{after_id}/file"

        if overlap_status == "mismatch":
            return ChangeDetectionResponse(
                before_image_id=before_id,
                after_image_id=after_id,
                before_filename=before_record["filename"],
                after_filename=after_record["filename"],
                before_capture_date=before_date,
                after_capture_date=after_date,
                before_date_source=before_date_src,
                after_date_source=after_date_src,
                can_compare=False,
                alignment_status="failed",
                alignment_message="Comparison skipped: geographic coordinates indicate the two images do not cover the same area.",
                keypoint_matches=0,
                inlier_count=0,
                inlier_ratio=None,
                overlap_status=overlap_status,
                overlap_distance_m=overlap_dist_m,
                overlap_message=overlap_msg,
                georeferenced_changes_available=False,
                georeferencing_note="Geographic projection unavailable because images do not overlap.",
                total_changed_regions=0,
                total_changed_area_pct=0.0,
                approximate_total_area_m2=None,
                regions=[],
                before_image_url=before_url,
                after_image_url=after_url,
                overlay_image_url=None,
                confidence_note="Images could not be compared due to geographic mismatch.",
                limitations=limitations,
                analyzed_at=datetime.now(timezone.utc),
            )

        # Resize AFTER to match BEFORE dimensions if different
        h_b, w_b = before_bgr.shape[:2]
        if after_bgr.shape[:2] != (h_b, w_b):
            after_bgr = cv2.resize(after_bgr, (w_b, h_b), interpolation=cv2.INTER_AREA)

        before_lum = _clahe_luminance(before_bgr)
        after_lum = _clahe_luminance(after_bgr)

        # Feature-based registration (ORB + BFMatcher + RANSAC Homography)
        orb = cv2.ORB_create(nfeatures=2500)
        kp_b, desc_b = orb.detectAndCompute(before_lum, None)
        kp_a, desc_a = orb.detectAndCompute(after_lum, None)

        good_matches = []
        if desc_b is not None and desc_a is not None and len(kp_b) >= 12 and len(kp_a) >= 12:
            bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=False)
            raw_matches = bf.knnMatch(desc_a, desc_b, k=2)
            for pair in raw_matches:
                if len(pair) == 2:
                    m, n = pair
                    if m.distance < 0.75 * n.distance:
                        good_matches.append(m)

        homography = None
        inlier_count = 0
        inlier_ratio: float | None = None

        if len(good_matches) >= 12:
            src_pts = np.float32([kp_a[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32([kp_b[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            H, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
            if H is not None and mask is not None:
                inlier_count = int(mask.ravel().sum())
                inlier_ratio = round(inlier_count / len(good_matches), 3)
                det = float(np.linalg.det(H[:2, :2]))
                if inlier_count >= 10 and inlier_ratio >= 0.15 and 0.1 <= abs(det) <= 10.0:
                    homography = H

        if homography is None:
            return ChangeDetectionResponse(
                before_image_id=before_id,
                after_image_id=after_id,
                before_filename=before_record["filename"],
                after_filename=after_record["filename"],
                before_capture_date=before_date,
                after_capture_date=after_date,
                before_date_source=before_date_src,
                after_date_source=after_date_src,
                can_compare=False,
                alignment_status="failed",
                alignment_message=(
                    f"Reliable image alignment failed ({len(good_matches)} feature matches, "
                    f"{inlier_count} RANSAC inliers). The images may depict different scenes, "
                    "extreme camera angle shifts, or heavy occlusion."
                ),
                keypoint_matches=len(good_matches),
                inlier_count=inlier_count,
                inlier_ratio=inlier_ratio,
                overlap_status=overlap_status,
                overlap_distance_m=overlap_dist_m,
                overlap_message=overlap_msg,
                georeferenced_changes_available=False,
                georeferencing_note="Changed regions cannot be projected because image alignment failed.",
                total_changed_regions=0,
                total_changed_area_pct=0.0,
                approximate_total_area_m2=None,
                regions=[],
                before_image_url=before_url,
                after_image_url=after_url,
                overlay_image_url=None,
                confidence_note="Alignment failed; no change regions were generated to avoid false results.",
                limitations=limitations,
                analyzed_at=datetime.now(timezone.utc),
            )

        # Warp AFTER luminance into BEFORE frame and compute valid overlap mask
        after_lum_warped = cv2.warpPerspective(after_lum, homography, (w_b, h_b))
        ones_mask = np.full((h_b, w_b), 255, dtype=np.uint8)
        valid_mask = cv2.warpPerspective(ones_mask, homography, (w_b, h_b))
        valid_mask = cv2.erode(valid_mask, np.ones((9, 9), np.uint8), iterations=1)

        before_blur = cv2.GaussianBlur(before_lum, (5, 5), 0)
        after_blur = cv2.GaussianBlur(after_lum_warped, (5, 5), 0)
        diff = cv2.absdiff(before_blur, after_blur)
        diff = cv2.bitwise_and(diff, diff, mask=valid_mask)

        valid_pixels = int(np.count_nonzero(valid_mask)) or (w_b * h_b)
        valid_diffs = diff[valid_mask > 0]
        otsu_val = 35
        if valid_diffs.size > 0:
            otsu_thresh, _ = cv2.threshold(
                valid_diffs, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
            )
            otsu_val = int(otsu_thresh)

        # Higher sensitivity -> lower threshold
        threshold_val = max(22, min(95, int(otsu_val * (1.35 - 0.65 * sensitivity))))
        _, binary = cv2.threshold(diff, threshold_val, 255, cv2.THRESH_BINARY)
        binary = cv2.bitwise_and(binary, binary, mask=valid_mask)

        kernel_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
        cleaned = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel_open)
        cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, kernel_close)

        contours, _ = cv2.findContours(
            cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

        min_area_px = max(150, int(0.001 * valid_pixels))
        filtered = [c for c in contours if cv2.contourArea(c) >= min_area_px]
        filtered.sort(key=cv2.contourArea, reverse=True)
        filtered = filtered[:25]

        # Check if BEFORE image supports drone georeferencing (EXIF GPS + AGL + 35mm focal length)
        cam = before_exif.camera
        is_near_nadir = (
            cam.gimbal_pitch_deg is not None and -95.0 <= cam.gimbal_pitch_deg <= -70.0
        )
        can_georef_changes = (
            before_exif.has_exif_gps
            and before_exif.exif_latitude is not None
            and before_exif.exif_longitude is not None
            and cam.relative_altitude_m is not None
            and cam.relative_altitude_m > 1.0
            and cam.focal_length_35mm is not None
            and cam.focal_length_35mm > 0
            and (is_near_nadir or cam.gimbal_pitch_deg is None)
        )

        gsd_m: float | None = None
        yaw_rad = 0.0
        if can_georef_changes and cam.relative_altitude_m and cam.focal_length_35mm:
            footprint_w_m = (FULL_FRAME_WIDTH_MM / cam.focal_length_35mm) * cam.relative_altitude_m
            gsd_m = footprint_w_m / w_b
            yaw_deg = (
                cam.gimbal_yaw_deg
                if cam.gimbal_yaw_deg is not None
                else (cam.flight_yaw_deg if cam.flight_yaw_deg is not None else 0.0)
            )
            yaw_rad = math.radians(yaw_deg)
            georef_note = (
                "Changed regions projected onto WGS-84 using BEFORE image drone EXIF metadata "
                "(unvalidated flat-terrain estimate)."
            )
        else:
            georef_note = (
                "Changed regions are shown in pixel space only; BEFORE image lacks drone EXIF GPS, "
                "relative altitude, and 35mm focal length required for geographic projection."
            )

        # Render visual change-detection overlay
        overlay = before_bgr.copy()
        tint = overlay.copy()
        cv2.drawContours(tint, filtered, -1, (38, 38, 220), -1)
        overlay = cv2.addWeighted(tint, 0.35, overlay, 0.65, 0)

        regions: list[ChangedRegion] = []
        total_changed_px = 0
        total_area_m2 = 0.0

        for idx, cnt in enumerate(filtered, start=1):
            x, y, w, h = cv2.boundingRect(cnt)
            area_px = int(cv2.contourArea(cnt))
            total_changed_px += area_px
            area_pct = round((area_px / valid_pixels) * 100.0, 2)

            roi_mask = np.zeros((h_b, w_b), dtype=np.uint8)
            cv2.drawContours(roi_mask, [cnt], -1, 255, -1)
            mean_diff = round(float(cv2.mean(diff, mask=roi_mask)[0]), 1)

            cx = x + w / 2.0
            cy = y + h / 2.0

            cv2.drawContours(overlay, [cnt], -1, (38, 38, 220), 2)
            cv2.rectangle(overlay, (x, y), (x + w, y + h), (11, 158, 245), 2)
            cv2.putText(
                overlay,
                f"#{idx}",
                (x + 4, max(18, y + 18)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )

            region_lat: float | None = None
            region_lon: float | None = None
            poly_coords: list[tuple[float, float]] | None = None
            area_m2: float | None = None

            if (
                can_georef_changes
                and gsd_m is not None
                and before_exif.exif_latitude is not None
                and before_exif.exif_longitude is not None
            ):
                area_m2 = round(area_px * (gsd_m ** 2), 2)
                total_area_m2 += area_m2

                def px_to_latlon(px: float, py: float) -> tuple[float, float]:
                    dx_m = (px - (w_b / 2.0)) * gsd_m
                    dy_m = ((h_b / 2.0) - py) * gsd_m
                    east_m = dx_m * math.cos(yaw_rad) + dy_m * math.sin(yaw_rad)
                    north_m = -dx_m * math.sin(yaw_rad) + dy_m * math.cos(yaw_rad)
                    return self.georef_service._geodesic_offset(
                        before_exif.exif_latitude,  # type: ignore[arg-type]
                        before_exif.exif_longitude,  # type: ignore[arg-type]
                        east_m,
                        north_m,
                    )

                region_lat, region_lon = px_to_latlon(cx, cy)
                poly_coords = [
                    px_to_latlon(float(x), float(y)),
                    px_to_latlon(float(x + w), float(y)),
                    px_to_latlon(float(x + w), float(y + h)),
                    px_to_latlon(float(x), float(y + h)),
                ]

            regions.append(
                ChangedRegion(
                    region_index=idx,
                    bbox=BoundingBox(
                        x1=float(x),
                        y1=float(y),
                        x2=float(x + w),
                        y2=float(y + h),
                    ),
                    center_px=(round(cx, 1), round(cy, 1)),
                    area_px=area_px,
                    area_pct=area_pct,
                    approximate_area_m2=area_m2,
                    mean_intensity_diff=mean_diff,
                    latitude=region_lat,
                    longitude=region_lon,
                    polygon_coords=poly_coords,
                    is_georeferenced=can_georef_changes,
                    note=(
                        "Projected onto WGS-84 from aligned BEFORE drone EXIF."
                        if can_georef_changes
                        else "Pixel-space region only (insufficient drone EXIF for map projection)."
                    ),
                )
            )

        self.settings.change_detection_dir.mkdir(parents=True, exist_ok=True)
        pair_key = f"{before_id}_{after_id}"
        overlay_path = self.settings.change_detection_dir / f"{pair_key}_overlay.jpg"
        cv2.imwrite(str(overlay_path), overlay)

        total_pct = round((total_changed_px / valid_pixels) * 100.0, 2)
        overlay_url = (
            f"{self.settings.api_v1_prefix}/change-detection/overlay/{pair_key}"
            f"?t={int(datetime.now(timezone.utc).timestamp() * 1000)}"
        )

        confidence_note = (
            f"ORB+RANSAC aligned with {inlier_count}/{len(good_matches)} inliers "
            f"({round((inlier_ratio or 0) * 100, 1)}%); CLAHE lighting normalization applied."
        )

        return ChangeDetectionResponse(
            before_image_id=before_id,
            after_image_id=after_id,
            before_filename=before_record["filename"],
            after_filename=after_record["filename"],
            before_capture_date=before_date,
            after_capture_date=after_date,
            before_date_source=before_date_src,
            after_date_source=after_date_src,
            can_compare=True,
            alignment_status="aligned",
            alignment_message="Images aligned successfully using ORB keypoints and RANSAC homography.",
            keypoint_matches=len(good_matches),
            inlier_count=inlier_count,
            inlier_ratio=inlier_ratio,
            overlap_status=overlap_status,
            overlap_distance_m=overlap_dist_m,
            overlap_message=overlap_msg,
            georeferenced_changes_available=can_georef_changes,
            georeferencing_note=georef_note,
            total_changed_regions=len(regions),
            total_changed_area_pct=total_pct,
            approximate_total_area_m2=round(total_area_m2, 2) if can_georef_changes else None,
            regions=regions,
            before_image_url=before_url,
            after_image_url=after_url,
            overlay_image_url=overlay_url,
            confidence_note=confidence_note,
            limitations=limitations,
            analyzed_at=datetime.now(timezone.utc),
        )
