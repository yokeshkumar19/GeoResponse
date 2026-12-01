import { Fragment, useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  ChevronDown,
  ChevronRight,
  Compass,
  Info,
  Play,
} from 'lucide-react';
import { runGeoreferencing } from '../../lib/api';
import type {
  GeorefDisplayStatus,
  GeoreferenceResponse,
  ImageMetadata,
} from '../../types/system';
import { GeoreferenceMap } from './GeoreferenceMap';

interface GeoreferencingPanelProps {
  images: ImageMetadata[];
  initialImageId?: string | null;
}

const STATUS_STYLES: Record<GeorefDisplayStatus, string> = {
  Georeferenced: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  'Approximate location only': 'border-amber-200 bg-amber-50 text-amber-900',
  'Not enough metadata': 'border-red-200 bg-red-50 text-red-900',
};

export function GeoreferencingPanel({
  images,
  initialImageId,
}: GeoreferencingPanelProps) {
  const [selectedImageId, setSelectedImageId] = useState<string>(
    initialImageId || images[0]?.id || '',
  );
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.25);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeoreferenceResponse | null>(null);
  const [expandedObjectIdx, setExpandedObjectIdx] = useState<number | null>(null);

  useEffect(() => {
    if (initialImageId) {
      setSelectedImageId(initialImageId);
      setResult(null);
      setError(null);
      setExpandedObjectIdx(null);
    } else if (!selectedImageId && images.length > 0) {
      setSelectedImageId(images[0].id);
    }
  }, [initialImageId, images, selectedImageId]);

  const handleRun = async () => {
    if (!selectedImageId) return;
    setIsRunning(true);
    setError(null);
    setExpandedObjectIdx(null);
    try {
      const data = await runGeoreferencing(selectedImageId, confidenceThreshold);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Georeferencing failed.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="georef-image-select"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Uploaded Image
            </label>
            <select
              id="georef-image-select"
              value={selectedImageId}
              onChange={(e) => {
                setSelectedImageId(e.target.value);
                setResult(null);
                setError(null);
                setExpandedObjectIdx(null);
              }}
              disabled={images.length === 0}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:bg-slate-50"
            >
              {images.length === 0 ? (
                <option value="">No uploaded images available</option>
              ) : (
                images.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.title ? `${img.title} (${img.filename})` : img.filename}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="lg:col-span-4">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="georef-conf"
                className="text-xs font-medium text-slate-700"
              >
                Detection Confidence
              </label>
              <span className="font-mono text-xs font-semibold text-slate-900">
                {(confidenceThreshold * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="georef-conf"
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={confidenceThreshold}
              onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              onClick={handleRun}
              disabled={!selectedImageId || isRunning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isRunning ? 'Georeferencing...' : 'Run Georeferencing'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {result && (
        <>
          {/* Clear Status Banner */}
          <div
            className={`rounded-lg border px-4 py-3 text-xs ${STATUS_STYLES[result.georef_status]}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Compass className="h-4 w-4" />
                <span>{result.status_label}</span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span>Method: {result.georeferencing_method}</span>
                {result.image_uncertainty_meters !== null && (
                  <span>Uncertainty: &plusmn;{result.image_uncertainty_meters} m</span>
                )}
              </div>
            </div>
          </div>

          {/* Map + EXIF/Camera Metadata */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <GeoreferenceMap result={result} />
            </div>

            <div className="space-y-4 xl:col-span-5">
              {/* Camera & EXIF Metadata */}
              <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Camera className="h-4 w-4 text-slate-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Extracted EXIF &amp; Drone Metadata
                  </h3>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 font-mono text-[11px]">
                  <div>
                    <dt className="text-slate-400">EXIF GPS</dt>
                    <dd className="text-slate-900">
                      {result.exif.has_exif_gps
                        ? `${result.exif.exif_latitude?.toFixed(6)}, ${result.exif.exif_longitude?.toFixed(6)}`
                        : 'Not present'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Selected Boundary</dt>
                    <dd className="text-slate-900">
                      {result.map_context_latitude !== null &&
                      result.map_context_longitude !== null
                        ? `${result.map_context_latitude.toFixed(6)}, ${result.map_context_longitude.toFixed(6)}`
                        : 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Camera</dt>
                    <dd className="text-slate-900 truncate">
                      {[result.exif.camera.make, result.exif.camera.model]
                        .filter(Boolean)
                        .join(' ') || 'Unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Focal (35mm / mm)</dt>
                    <dd className="text-slate-900">
                      {result.exif.camera.focal_length_35mm
                        ? `${result.exif.camera.focal_length_35mm} mm eq.`
                        : '—'}{' '}
                      / {result.exif.camera.focal_length_mm ?? '—'} mm
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Relative Alt (AGL)</dt>
                    <dd className="text-slate-900">
                      {result.exif.camera.relative_altitude_m !== null
                        ? `${result.exif.camera.relative_altitude_m} m`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Gimbal Pitch / Yaw</dt>
                    <dd className="text-slate-900">
                      {result.exif.camera.gimbal_pitch_deg ?? '—'}&deg; /{' '}
                      {result.exif.camera.gimbal_yaw_deg ??
                        result.exif.camera.flight_yaw_deg ??
                        '—'}
                      &deg;
                    </dd>
                  </div>
                  {result.gsd_cm_per_px !== null && (
                    <>
                      <div>
                        <dt className="text-slate-400">Est. GSD</dt>
                        <dd className="text-slate-900">{result.gsd_cm_per_px} cm/px</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Footprint</dt>
                        <dd className="text-slate-900">
                          {result.footprint_width_m} &times; {result.footprint_height_m} m
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                {result.exif.missing_fields.length > 0 && (
                  <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                    <div className="font-semibold text-slate-700 mb-1">
                      Missing Metadata Fields:
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {result.exif.missing_fields.map((field) => (
                        <li key={field}>{field}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {/* Calibration & Terrain Caveats */}
              <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Info className="h-4 w-4 text-slate-500" />
                  <span>Calibration, Terrain &amp; Accuracy Notes</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                  {result.calibration_and_terrain_notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Detected Objects & Geographic Assignment Table */}
          <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Detected Objects &amp; Geographic Assignment
              </h3>
              <span className="font-mono text-[11px] text-slate-500">
                {result.objects.length}{' '}
                {result.objects.length === 1 ? 'object' : 'objects'}
              </span>
            </div>

            {result.objects.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No objects detected above {(confidenceThreshold * 100).toFixed(0)}%
                confidence.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">#</th>
                      <th className="px-4 py-2">Object</th>
                      <th className="px-4 py-2">BBox (px)</th>
                      <th className="px-4 py-2">Coordinates</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2">Uncertainty</th>
                      <th className="px-4 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.objects.map((obj) => {
                      const isExpanded = expandedObjectIdx === obj.object_index;
                      const hasReasons = obj.failure_reasons.length > 0;
                      return (
                        <Fragment key={obj.object_index}>
                          <tr className="hover:bg-slate-50/60">
                            <td className="px-4 py-2 font-mono text-slate-400">
                              {obj.object_index}
                            </td>
                            <td className="px-4 py-2 font-medium text-slate-900">
                              {obj.label}{' '}
                              <span className="font-mono text-[11px] text-slate-500">
                                ({(obj.confidence * 100).toFixed(0)}%)
                              </span>
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                              [{obj.bbox.x1}, {obj.bbox.y1}, {obj.bbox.x2},{' '}
                              {obj.bbox.y2}]
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px] text-slate-800">
                              {obj.latitude !== null && obj.longitude !== null
                                ? `${obj.latitude.toFixed(6)}, ${obj.longitude.toFixed(6)}`
                                : 'Unavailable'}
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px]">
                              <span
                                className={`inline-block rounded border px-1.5 py-0.5 ${STATUS_STYLES[obj.georef_status]}`}
                              >
                                {obj.georef_status}
                              </span>
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px] text-slate-600">
                              {obj.uncertainty_meters !== null
                                ? `±${obj.uncertainty_meters} m`
                                : '—'}
                            </td>
                            <td className="px-4 py-2 text-[11px]">
                              {hasReasons ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedObjectIdx(
                                      isExpanded ? null : obj.object_index,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-3 w-3" />
                                  ) : (
                                    <ChevronRight className="h-3 w-3" />
                                  )}
                                  <span>Why?</span>
                                </button>
                              ) : (
                                <span className="text-slate-500">{obj.note}</span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && hasReasons && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={7} className="px-6 py-2.5 text-[11px] text-slate-700">
                                <div className="font-semibold text-slate-900 mb-1">
                                  Why object #{obj.object_index} ({obj.label}) could not be georeferenced:
                                </div>
                                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                                  {obj.failure_reasons.map((reason, rIdx) => (
                                    <li key={rIdx}>{reason}</li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
