import { useCallback, useEffect, useState } from 'react';
import { ImageUploadForm } from '../components/images/ImageUploadForm';
import { UploadedImagesList } from '../components/images/UploadedImagesList';
import { deleteImage, fetchImages } from '../lib/api';
import type { ImageMetadata } from '../types/system';

interface ImageInputPageProps {
  onSelectForDetection?: (imageId: string) => void;
}

export function ImageInputPage({ onSelectForDetection }: ImageInputPageProps) {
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

  const handleUploaded = (item: ImageMetadata) => {
    setImages((prev) => [item, ...prev]);
  };

  const handleDelete = async (imageId: string) => {
    try {
      await deleteImage(imageId);
      setImages((prev) => prev.filter((img) => img.id !== imageId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete image');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Image Input &amp; Location Tagging
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Upload disaster imagery and record an approximate location using OpenStreetMap.
          </p>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          ENDPOINT: /api/v1/images/upload
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ImageUploadForm onUploaded={handleUploaded} />
        </div>
        <div className="xl:col-span-5">
          <UploadedImagesList
            images={images}
            isLoading={isLoading}
            onDelete={handleDelete}
            onDetectObjects={onSelectForDetection}
          />
        </div>
      </div>
    </div>
  );
}
