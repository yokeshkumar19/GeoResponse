import { MapPin, ScanSearch, Trash2 } from 'lucide-react';
import { resolveApiUrl } from '../../lib/api';
import type { ImageMetadata } from '../../types/system';

interface UploadedImagesListProps {
  images: ImageMetadata[];
  isLoading: boolean;
  onDelete: (imageId: string) => void;
  onDetectObjects?: (imageId: string) => void;
}

export function UploadedImagesList({
  images,
  isLoading,
  onDelete,
  onDetectObjects,
}: UploadedImagesListProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Ingested Imagery Registry
          </h2>
          <p className="text-xs text-slate-500">
            Saved images and approximate location metadata
          </p>
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          {images.length} {images.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {isLoading ? (
        <div className="p-6 text-center text-xs text-slate-500">
          Loading uploaded imagery...
        </div>
      ) : images.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          No disaster images uploaded yet. Use the form to upload an image and tag an
          approximate location.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {images.map((item) => (
            <article key={item.id} className="flex gap-3 p-4">
              <img
                src={resolveApiUrl(item.file_url)}
                alt={item.title || item.filename}
                className="h-16 w-16 shrink-0 rounded-md border border-slate-200 object-cover bg-slate-100"
              />

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-slate-900">
                      {item.title || item.filename}
                    </h3>
                    {item.title && (
                      <div className="truncate font-mono text-[11px] text-slate-400">
                        {item.filename}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                    title="Delete record"
                    aria-label={`Delete ${item.filename}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {item.notes && (
                  <p className="text-xs text-slate-600 line-clamp-2">{item.notes}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {item.latitude !== null && item.longitude !== null ? (
                    <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] text-sky-900">
                      <MapPin className="h-3 w-3 text-sky-600" />
                      {item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                      No GPS coordinates
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500">
                    {item.location_accuracy_note}
                  </span>
                </div>

                {onDetectObjects && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onDetectObjects(item.id)}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <ScanSearch className="h-3 w-3 text-sky-600" />
                      <span>Detect Objects</span>
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
