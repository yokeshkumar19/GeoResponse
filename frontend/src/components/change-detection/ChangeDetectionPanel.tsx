import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  GitCompareArrows,
  Info,
  Layers,
  Upload,
} from 'lucide-react';
import { resolveApiUrl, runChangeDetection, uploadImage } from '../../lib/api';
import type { ChangeDetectionResponse, ImageMetadata } from '../../types/system';
import { ChangeDetectionMap } from './ChangeDetectionMap';

interface ChangeDetectionPanelProps {
  images: ImageMetadata[];
  onAfterImageUploaded: (item: ImageMetadata) => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function ChangeDetectionPanel({
  images,
  onAfterImageUploaded,
}: ChangeDetectionPanelProps) {
  const afterFileRef = useRef<HTMLInputElement | null>(null);
  const [beforeId, setBeforeId] = useState<string>(images[0]?.id || '');
  const [afterId, setAfterId] = useState<string>(
    images[1]?.id || images[0]?.id || '',
  );
  const [sensitivity, setSensitivity] = useState(0.5);
  const [isUploadingAfter, setIsUploadingAfter] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ChangeDetectionResponse | null>(null);
  const [selectedRegionIdx, setSelectedRegionIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!beforeId && images.length > 0) {
      setBeforeId(images[0].id);
    }
    if (!afterId && images.length > 0) {
      setAfterId(images[1]?.id || images[0].id);
    }
  }, [images, beforeId, afterId]);

  const beforeImage = images.find((img) => img.id === beforeId) ?? null;
  const afterImage = images.find((img) => img.id === afterId) ?? null;

  const handleUploadAfter = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploadingAfter(true);
    try {
      const created = await uploadImage({
        file,
        title: `After: ${file.name}`,
        locationSource: 'unspecified',
      });
      onAfterImageUploaded(created);
      setAfterId(created.id);
      setResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload AFTER image.');
    } finally {
      setIsUploadingAfter(false);
      if (afterFileRef.current) {
        afterFileRef.current.value = '';
      }
    }
  };

  const handleCompare = async () => {
    if (!beforeId || !afterId) return;
    setIsRunning(true);
    setError(null);
    setSelectedRegionIdx(null);
    try {
      const data = await runChangeDetection(beforeId, afterId, sensitivity);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Change detection failed.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Selection & Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="cd-before-select"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              BEFORE Image (Baseline)
            </label>
            <select
              id="cd-before-select"
              value={beforeId}
              onChange={(e) => {
                setBeforeId(e.target.value);
                setResult(null);
              }}
              disabled={images.length === 0}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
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
                htmlFor="cd-after-select"
                className="text-xs font-medium text-slate-700"
              >
                AFTER Image
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium text-sky-700 hover:text-sky-900">
                <Upload className="h-3 w-3" />
                <span>{isUploadingAfter ? 'Uploading...' : 'Upload New'}</span>
                <input
                  ref={afterFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff"
                  onChange={handleUploadAfter}
                  className="sr-only"
                />
              </label>
            </div>
            <select
              id="cd-after-select"
              value={afterId}
              onChange={(e) => {
                setAfterId(e.target.value);
                setResult(null);
              }}
              disabled={images.length === 0}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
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

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="cd-sensitivity"
                className="text-xs font-medium text-slate-700"
              >
                Sensitivity
              </label>
              <span className="font-mono text-xs font-semibold text-slate-900">
                {(sensitivity * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="cd-sensitivity"
              type="range"
              min={0.1}
              max={0.9}
              step={0.1}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={handleCompare}
              disabled={!beforeId || !afterId || isRunning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              <span>{isRunning ? 'Aligning...' : 'Compare'}</span>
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

      {/* Side-by-Side Before & After Preview */}
      {beforeImage && afterImage && (
        <section
          className={`grid grid-cols-1 gap-4 ${
            result?.overlay_image_url ? 'lg:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          <div className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-900">BEFORE</span>
              <span className="truncate max-w-[180px] font-mono text-[11px] text-slate-500">
                {beforeImage.filename}
              </span>
            </div>
            <div className="flex min-h-[220px] items-center justify-center bg-slate-100 p-2.5">
              <img
                src={resolveApiUrl(beforeImage.file_url)}
                alt={`Before: ${beforeImage.filename}`}
                className="max-h-[320px] w-auto rounded border border-slate-200 object-contain"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-900">AFTER</span>
              <span className="truncate max-w-[180px] font-mono text-[11px] text-slate-500">
                {afterImage.filename}
              </span>
            </div>
            <div className="flex min-h-[220px] items-center justify-center bg-slate-100 p-2.5">
              <img
                src={resolveApiUrl(afterImage.file_url)}
                alt={`After: ${afterImage.filename}`}
                className="max-h-[320px] w-auto rounded border border-slate-200 object-contain"
              />
            </div>
          </div>

          {result?.overlay_image_url && (
            <div className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-slate-900">
                  CHANGE OVERLAY
                </span>
                <span className="font-mono text-[11px] text-red-700">
                  {result.total_changed_regions} regions
                </span>
              </div>
              <div className="flex min-h-[220px] items-center justify-center bg-slate-100 p-2.5">
                <img
                  src={resolveApiUrl(result.overlay_image_url)}
                  alt="Visual change detection overlay"
                  className="max-h-[320px] w-auto rounded border border-slate-200 object-contain"
                />
              </div>
            </div>
          )}
        </section>
      )}

      {result && (
        <>
          {/* Alignment & Overlap Diagnostic Banner */}
          <div
            className={`rounded-lg border px-4 py-3 text-xs ${
              result.can_compare
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {result.can_compare ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <div className="space-y-1">
                <div className="font-semibold">{result.alignment_message}</div>
                <div className="font-mono text-[11px] opacity-90">
                  {result.overlap_message} • {result.confidence_note}
                </div>
              </div>
            </div>
          </div>

          {/* Summary Statistics */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Changed Regions</span>
                <Layers className="h-4 w-4 text-slate-600" />
              </div>
              <div className="mt-2 font-mono text-lg font-semibold text-slate-900">
                {result.total_changed_regions}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                {result.total_changed_area_pct}% of valid overlap
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Approx. Changed Area</span>
                <GitCompareArrows className="h-4 w-4 text-slate-600" />
              </div>
              <div className="mt-2 font-mono text-lg font-semibold text-slate-900">
                {result.approximate_total_area_m2 !== null
                  ? `${result.approximate_total_area_m2} m²`
                  : 'Unmeasured'}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                {result.georeferenced_changes_available
                  ? 'Flat-terrain GSD estimate'
                  : 'Requires drone GSD metadata'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>BEFORE Capture Date</span>
                <Calendar className="h-4 w-4 text-slate-600" />
              </div>
              <div className="mt-2 font-mono text-xs font-semibold text-slate-900">
                {formatDate(result.before_capture_date)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                {result.before_date_source}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>AFTER Capture Date</span>
                <Calendar className="h-4 w-4 text-slate-600" />
              </div>
              <div className="mt-2 font-mono text-xs font-semibold text-slate-900">
                {formatDate(result.after_capture_date)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                {result.after_date_source}
              </div>
            </div>
          </section>

          {/* Limitations Banner */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-1.5">
              <Info className="h-4 w-4 text-slate-500" />
              <span>Interpretation &amp; Limitations</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
              {result.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </section>

          {/* Map + Region Inspector */}
          {result.can_compare && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="xl:col-span-6">
                <ChangeDetectionMap
                  result={result}
                  selectedRegionIdx={selectedRegionIdx}
                />
              </div>

              <div className="xl:col-span-6">
                <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Changed Regions Inspector
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">
                      Click a row to highlight
                    </span>
                  </div>

                  {result.regions.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No significant changed regions detected at current sensitivity.
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Area</th>
                            <th className="px-3 py-2">Diff</th>
                            <th className="px-3 py-2">Coordinates</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {result.regions.map((reg) => {
                            const isSelected = selectedRegionIdx === reg.region_index;
                            return (
                              <tr
                                key={reg.region_index}
                                onClick={() =>
                                  setSelectedRegionIdx(
                                    isSelected ? null : reg.region_index,
                                  )
                                }
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-sky-50'
                                    : 'hover:bg-slate-50/70'
                                }`}
                              >
                                <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                  #{reg.region_index}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                                  {reg.area_pct}%
                                  {reg.approximate_area_m2 !== null
                                    ? ` (~${reg.approximate_area_m2} m²)`
                                    : ` (${reg.area_px} px)`}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                                  {reg.mean_intensity_diff}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                                  {reg.is_georeferenced &&
                                  reg.latitude !== null &&
                                  reg.longitude !== null
                                    ? `${reg.latitude.toFixed(6)}, ${reg.longitude.toFixed(6)}`
                                    : 'Pixel space only'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
