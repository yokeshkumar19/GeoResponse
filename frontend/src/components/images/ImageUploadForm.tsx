import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, ImagePlus, SlidersHorizontal, Upload, X } from 'lucide-react';
import { uploadImage } from '../../lib/api';
import type { ImageMetadata, SelectedLocation } from '../../types/system';
import { LocationPickerMap } from './LocationPickerMap';

interface ImageUploadFormProps {
  onUploaded: (item: ImageMetadata) => void;
}

export function ImageUploadForm({ onUploaded }: ImageUploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [location, setLocation] = useState<SelectedLocation | null>(null);

  // Optional manual GPS entry state
  const [showManualGps, setShowManualGps] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Keep manual inputs synced when user clicks or drags on the map
  useEffect(() => {
    if (location) {
      setManualLat(location.latitude.toFixed(6));
      setManualLng(location.longitude.toFixed(6));
      setManualError(null);
    } else {
      setManualLat('');
      setManualLng('');
    }
  }, [location]);

  // Clean up object URL for local preview
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setSubmitError(null);
    setSubmitSuccess(null);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleApplyManualGps = () => {
    setManualError(null);
    const trimmedLat = manualLat.trim();
    const trimmedLng = manualLng.trim();

    if (!trimmedLat && !trimmedLng) {
      setLocation(null);
      return;
    }

    const lat = Number(trimmedLat);
    const lng = Number(trimmedLng);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setManualError('Latitude must be a valid number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setManualError('Longitude must be a valid number between -180 and 180.');
      return;
    }

    setLocation({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      source: 'manual_entry',
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!selectedFile) {
      setSubmitError('Please select an image file to upload.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await uploadImage({
        file: selectedFile,
        title,
        notes,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        locationSource: location?.source ?? 'unspecified',
      });

      onUploaded(created);
      setSubmitSuccess(
        created.latitude !== null && created.longitude !== null
          ? `Uploaded "${created.filename}" with approximate coordinates (${created.latitude}, ${created.longitude}).`
          : `Uploaded "${created.filename}" without GPS coordinates.`,
      );
      setSelectedFile(null);
      setTitle('');
      setNotes('');
      setLocation(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-slate-200 bg-white shadow-2xs"
    >
      <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Upload Disaster Imagery &amp; Approximate Location
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Select an image and optionally pin its approximate location on OpenStreetMap.
        </p>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {/* Image File Picker */}
        <div>
          <label
            htmlFor="imagery-file-input"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Imagery File <span className="text-red-600">*</span>
          </label>

          {!selectedFile ? (
            <label
              htmlFor="imagery-file-input"
              className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center hover:border-sky-400 hover:bg-sky-50/30 transition-colors"
            >
              <ImagePlus className="h-6 w-6 text-slate-400" aria-hidden="true" />
              <span className="mt-2 text-xs font-medium text-slate-700">
                Click to select disaster image
              </span>
              <span className="mt-0.5 font-mono text-[11px] text-slate-500">
                JPEG, PNG, WebP, or TIFF (max 25 MB)
              </span>
              <input
                id="imagery-file-input"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-3 min-w-0">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Selected preview"
                    className="h-12 w-12 shrink-0 rounded border border-slate-200 object-cover bg-white"
                  />
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-900">
                    {selectedFile.name}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearFile}
                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label="Remove selected file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Metadata Fields */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="image-title"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Title / Sector Label <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="image-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Coastal Road Bridge Washout"
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>
          <div>
            <label
              htmlFor="image-notes"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Field Notes <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="image-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Ground-level photo facing north"
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Interactive Leaflet OpenStreetMap Picker */}
        <LocationPickerMap value={location} onChange={setLocation} />

        {/* Optional Manual GPS Entry */}
        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <button
            type="button"
            onClick={() => setShowManualGps((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
              Optional Manual GPS Entry
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {showManualGps ? 'Hide' : 'Expand'}
            </span>
          </button>

          {showManualGps && (
            <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="manual-lat"
                    className="block font-mono text-[11px] text-slate-600 mb-1"
                  >
                    Latitude (-90 to 90)
                  </label>
                  <input
                    id="manual-lat"
                    type="text"
                    inputMode="decimal"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    placeholder="e.g., 37.774900"
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-lng"
                    className="block font-mono text-[11px] text-slate-600 mb-1"
                  >
                    Longitude (-180 to 180)
                  </label>
                  <input
                    id="manual-lng"
                    type="text"
                    inputMode="decimal"
                    value={manualLng}
                    onChange={(e) => setManualLng(e.target.value)}
                    placeholder="e.g., -122.419400"
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleApplyManualGps}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Apply to Map
                  </button>
                </div>
              </div>
              {manualError && (
                <p className="text-xs text-red-700">{manualError}</p>
              )}
            </div>
          )}
        </div>

        {/* Feedback Banners */}
        {submitError && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {submitError}
          </div>
        )}
        {submitSuccess && (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {/* Submit */}
        <div className="flex items-center justify-end border-t border-slate-100 pt-3">
          <button
            type="submit"
            disabled={isSubmitting || !selectedFile}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isSubmitting ? 'Uploading...' : 'Upload Image & Metadata'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
