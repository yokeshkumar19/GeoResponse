import { useCallback, useEffect, useState } from 'react';
import { ObjectDetectionPanel } from '../components/detection/ObjectDetectionPanel';
import { fetchImages } from '../lib/api';
import type { ImageMetadata } from '../types/system';

interface ObjectDetectionPageProps {
  initialImageId?: string | null;
  onSendToGeoreferencing?: (imageId: string) => void;
}

export function ObjectDetectionPage({
  initialImageId,
  onSendToGeoreferencing,
}: ObjectDetectionPageProps) {
  const [images, setImages] = useState<ImageMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadImages = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const res = await fetchImages(signal);
      setImages(res.items);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load uploaded images');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadImages(controller.signal);
    return () => controller.abort();
  }, [loadImages]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Object Detection Agent
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Local Ultralytics YOLO + OpenCV inference for visible objects (people, cars, buses, trucks).
          </p>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          ENDPOINT: /api/v1/detection/:imageId
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading uploaded imagery registry...
        </div>
      ) : (
        <ObjectDetectionPanel
          images={images}
          initialImageId={initialImageId}
          onSendToGeoreferencing={onSendToGeoreferencing}
        />
      )}
    </div>
  );
}
