import { useEffect, useState } from 'react';
import { AlertCircle, Compass, Info, Play, ScanSearch } from 'lucide-react';
import { resolveApiUrl, runObjectDetection } from '../../lib/api';
import type { DetectionResponse, ImageMetadata } from '../../types/system';

interface ObjectDetectionPanelProps {
  images: ImageMetadata[];
  initialImageId?: string | null;
  onSendToGeoreferencing?: (imageId: string) => void;
}

export function ObjectDetectionPanel({
  images,
  initialImageId,
  onSendToGeoreferencing,
}: ObjectDetectionPanelProps) {
  const [selectedImageId, setSelectedImageId] = useState<string>(
    initialImageId || images[0]?.id || '',
  );
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.25);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionResponse | null>(null);

  useEffect(() => {
    if (initialImageId) {
      setSelectedImageId(initialImageId);
      setResult(null);
      setError(null);
    } else if (!selectedImageId && images.length > 0) {
      setSelectedImageId(images[0].id);
    }
  }, [initialImageId, images, selectedImageId]);

  const selectedImage = images.find((img) => img.id === selectedImageId) ?? null;

  const handleRunDetection = async () => {
    if (!selectedImageId) return;
    setIsRunning(true);
    setError(null);
    try {
      const data = await runObjectDetection(selectedImageId, confidenceThreshold);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Object detection failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const categoryEntries = result ? Object.entries(result.category_counts) : [];

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="detection-image-select"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Uploaded Disaster Image
            </label>
            <select
              id="detection-image-select"
              value={selectedImageId}
              onChange={(e) => {
                setSelectedImageId(e.target.value);
                setResult(null);
                setError(null);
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
                htmlFor="confidence-slider"
                className="text-xs font-medium text-slate-700"
              >
                Confidence Threshold
              </label>
              <span className="font-mono text-xs font-semibold text-slate-900">
                {(confidenceThreshold * 100).toFixed(0)}% ({confidenceThreshold.toFixed(2)})
              </span>
            </div>
            <input
              id="confidence-slider"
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
              onClick={handleRunDetection}
              disabled={!selectedImageId || isRunning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isRunning ? 'Running YOLO...' : 'Run Object Detection'}</span>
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

      {/* Side-by-Side Comparison */}
      {selectedImage && (
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <span className="text-xs font-semibold text-slate-900">
                Original Uploaded Image
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {selectedImage.filename}
              </span>
            </div>
            <div className="flex min-h-[260px] items-center justify-center bg-slate-100 p-3">
              <img
                src={resolveApiUrl(selectedImage.file_url)}
                alt={`Original: ${selectedImage.filename}`}
                className="max-h-[380px] w-auto rounded border border-slate-200 object-contain"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <span className="text-xs font-semibold text-slate-900">
                Analysed Image (YOLO + OpenCV)
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {result ? `${result.model_name} @ ${result.confidence_threshold}` : 'Pending'}
              </span>
            </div>
            <div className="flex min-h-[260px] items-center justify-center bg-slate-100 p-3">
              {result ? (
                <img
                  src={resolveApiUrl(result.annotated_image_url)}
                  alt={`Analysed: ${result.filename}`}
                  className="max-h-[380px] w-auto rounded border border-slate-200 object-contain"
                />
              ) : (
                <div className="text-center text-xs text-slate-500 px-4">
                  <ScanSearch className="mx-auto h-6 w-6 text-slate-400 mb-2" />
                  Click <strong>Run Object Detection</strong> to generate bounding boxes and
                  category counts.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Results & Category Counts */}
      {result && (
        <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Detection Summary &amp; Category Counts
              </h3>
              <p className="text-xs text-slate-500">
                {result.image_width} × {result.image_height} px • {result.total_detections}{' '}
                {result.total_detections === 1 ? 'object' : 'objects'} detected
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {categoryEntries.length === 0 ? (
                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                  No objects above {(result.confidence_threshold * 100).toFixed(0)}%
                </span>
              ) : (
                categoryEntries.map(([label, count]) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded border border-sky-200 bg-sky-50 px-2.5 py-1 font-mono text-xs font-medium text-sky-950"
                  >
                    <span>{label}</span>
                    <span className="rounded bg-sky-200/70 px-1.5 py-0.2 text-[11px] font-semibold">
                      {count}
                    </span>
                  </span>
                ))
              )}
              {onSendToGeoreferencing && (
                <button
                  type="button"
                  onClick={() => onSendToGeoreferencing(result.image_id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Georeference Objects</span>
                </button>
              )}
            </div>
          </div>

          {/* Honest interpretation disclaimer */}
          <div className="flex items-start gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>{result.disclaimer}</span>
          </div>

          {result.detections.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2">#</th>
                    <th className="px-4 py-2">Class Label</th>
                    <th className="px-4 py-2">Confidence</th>
                    <th className="px-4 py-2">Bounding Box (x1, y1, x2, y2)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.detections.map((det, idx) => (
                    <tr key={`${det.label}-${idx}`} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2 font-mono text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-2 font-medium text-slate-900">
                        {det.label}
                      </td>
                      <td className="px-4 py-2 font-mono text-slate-700">
                        {(det.confidence * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                        [{det.bbox.x1}, {det.bbox.y1}, {det.bbox.x2}, {det.bbox.y2}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
