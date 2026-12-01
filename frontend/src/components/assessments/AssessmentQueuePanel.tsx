import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAssessment,
  deleteAssessment,
  resolveApiUrl,
  updateAssessmentStatus,
} from '../../lib/api';
import type {
  AssessmentRecord,
  AssessmentStatus,
  ImageMetadata,
  PriorityTier,
} from '../../types/system';

interface AssessmentQueuePanelProps {
  assessments: AssessmentRecord[];
  images: ImageMetadata[];
  isLoading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (v: string) => void;
  statusFilter: AssessmentStatus | '';
  onStatusFilterChange: (v: AssessmentStatus | '') => void;
  priorityFilter: PriorityTier | '';
  onPriorityFilterChange: (v: PriorityTier | '') => void;
  sortValue: string;
  onSortChange: (v: string) => void;
  onCreated: (rec: AssessmentRecord) => void;
  onUpdated: (rec: AssessmentRecord) => void;
  onDeleted: (id: string) => void;
}

const STATUS_OPTIONS: AssessmentStatus[] = [
  'Pending',
  'Under Review',
  'Approved',
  'Completed',
];

const STATUS_BADGE: Record<AssessmentStatus, string> = {
  Pending: 'border-amber-200 bg-amber-50 text-amber-800',
  'Under Review': 'border-sky-200 bg-sky-50 text-sky-800',
  Approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Completed: 'border-slate-200 bg-slate-100 text-slate-700',
};

const PRIORITY_BADGE: Record<PriorityTier, string> = {
  High: 'border-red-200 bg-red-50 text-red-800',
  Medium: 'border-amber-200 bg-amber-50 text-amber-800',
  Low: 'border-slate-200 bg-slate-50 text-slate-700',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function AssessmentQueuePanel({
  assessments,
  images,
  isLoading,
  error,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  sortValue,
  onSortChange,
  onCreated,
  onUpdated,
  onDeleted,
}: AssessmentQueuePanelProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [newImageId, setNewImageId] = useState(images[0]?.id || '');
  const [beforeId, setBeforeId] = useState('');
  const [afterId, setAfterId] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedAssessment, setSelectedAssessment] =
    useState<AssessmentRecord | null>(null);
  const [detailNotes, setDetailNotes] = useState('');
  const [detailStatus, setDetailStatus] = useState<AssessmentStatus>('Pending');
  const [isSavingDetail, setIsSavingDetail] = useState(false);

  const handleOpenDetail = (rec: AssessmentRecord) => {
    setSelectedAssessment(rec);
    setDetailStatus(rec.status);
    setDetailNotes(rec.reviewer_notes || '');
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = newImageId || images[0]?.id;
    if (!targetId) {
      setActionError('Select an uploaded image to submit an assessment.');
      return;
    }
    setIsSubmitting(true);
    setActionError(null);
    try {
      const created = await createAssessment({
        image_id: targetId,
        before_image_id: beforeId || null,
        after_image_id: afterId || null,
        confidence_threshold: 0.25,
        reviewer_notes: newNotes,
      });
      onCreated(created);
      setShowCreate(false);
      setNewNotes('');
      handleOpenDetail(created);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to submit assessment.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInlineStatusChange = async (
    rec: AssessmentRecord,
    nextStatus: AssessmentStatus,
  ) => {
    setActionError(null);
    try {
      const updated = await updateAssessmentStatus(rec.assessment_id, nextStatus);
      onUpdated(updated);
      if (selectedAssessment?.assessment_id === rec.assessment_id) {
        setSelectedAssessment(updated);
        setDetailStatus(updated.status);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update status.',
      );
    }
  };

  const handleSaveDetail = async () => {
    if (!selectedAssessment) return;
    setIsSavingDetail(true);
    setActionError(null);
    try {
      const updated = await updateAssessmentStatus(
        selectedAssessment.assessment_id,
        detailStatus,
        detailNotes,
      );
      onUpdated(updated);
      setSelectedAssessment(updated);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to save reviewer changes.',
      );
    } finally {
      setIsSavingDetail(false);
    }
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    try {
      await deleteAssessment(id);
      onDeleted(id);
      if (selectedAssessment?.assessment_id === id) {
        setSelectedAssessment(null);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to delete assessment.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Search, Filter, Sort, Submit */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search ID, image, location..."
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                onStatusFilterChange(e.target.value as AssessmentStatus | '')
              }
              aria-label="Filter by status"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) =>
                onPriorityFilterChange(e.target.value as PriorityTier | '')
              }
              aria-label="Filter by priority"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>

            <select
              value={sortValue}
              onChange={(e) => onSortChange(e.target.value)}
              aria-label="Sort assessments"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="submitted_at:desc">Newest First</option>
              <option value="submitted_at:asc">Oldest First</option>
              <option value="priority_score:desc">Highest Priority</option>
              <option value="priority_score:asc">Lowest Priority</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!newImageId && images.length > 0) setNewImageId(images[0].id);
              setShowCreate((prev) => !prev);
            }}
            disabled={images.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Submit Assessment</span>
          </button>
        </div>

        {/* Inline Submit Assessment Form */}
        {showCreate && (
          <form
            onSubmit={handleCreateSubmit}
            className="rounded-md border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Submit Uploaded Image to Assessment Queue
              </span>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close submit assessment form"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Target Image *
                </label>
                <select
                  value={newImageId || images[0]?.id || ''}
                  onChange={(e) => setNewImageId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {images.map((img) => (
                    <option key={img.id} value={img.id}>
                      {img.title || img.filename}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  BEFORE Image (optional)
                </label>
                <select
                  value={beforeId}
                  onChange={(e) => setBeforeId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">None</option>
                  {images.map((img) => (
                    <option key={img.id} value={img.id}>
                      {img.title || img.filename}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  AFTER Image (optional)
                </label>
                <select
                  value={afterId}
                  onChange={(e) => setAfterId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">None</option>
                  {images.map((img) => (
                    <option key={img.id} value={img.id}>
                      {img.title || img.filename}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Optional initial reviewer notes..."
                className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Processing & Saving...' : 'Run & Submit'}
              </button>
            </div>
          </form>
        )}

        {(error || actionError) && (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{actionError || error}</span>
          </div>
        )}
      </section>

      {/* Queue Table */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading disaster assessments...
          </div>
        ) : assessments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No disaster assessments found. Click <strong>Submit Assessment</strong> to
            analyze an uploaded image and add it to the review queue.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">ID</th>
                  <th className="px-4 py-2.5">Image / Sector</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Detections &amp; Changes</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Submitted</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assessments.map((rec) => {
                  const isSelected =
                    selectedAssessment?.assessment_id === rec.assessment_id;
                  const objSummary =
                    Object.entries(rec.detected_objects_counts)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ') || 'None';
                  return (
                    <tr
                      key={rec.assessment_id}
                      className={
                        isSelected ? 'bg-sky-50/60' : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {rec.assessment_id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {rec.title || rec.filename}
                        </div>
                        {rec.title && (
                          <div className="font-mono text-[10px] text-slate-400">
                            {rec.filename}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] text-slate-700">
                          {rec.location_label}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {rec.georef_status}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-700">
                        <div className="font-mono">{objSummary}</div>
                        {rec.change_detection_summary && (
                          <div className="mt-0.5 text-slate-500 line-clamp-1">
                            {rec.change_detection_summary}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${PRIORITY_BADGE[rec.priority_tier]}`}
                        >
                          {rec.priority_tier} ({rec.priority_score})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={rec.status}
                          onChange={(e) =>
                            void handleInlineStatusChange(
                              rec,
                              e.target.value as AssessmentStatus,
                            )
                          }
                          aria-label={`Status for ${rec.assessment_id}`}
                          className={`rounded border px-2 py-1 font-mono text-[11px] font-medium ${STATUS_BADGE[rec.status]}`}
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s} className="bg-white text-slate-900">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {formatDate(rec.submitted_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(rec)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Review</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(rec.assessment_id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete assessment"
                            aria-label={`Delete assessment ${rec.assessment_id}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Individual Assessment Detail Panel */}
      {selectedAssessment && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Assessment Review: {selectedAssessment.assessment_id}
                </h3>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${PRIORITY_BADGE[selectedAssessment.priority_tier]}`}
                >
                  {selectedAssessment.priority_tier} ({selectedAssessment.priority_score})
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {selectedAssessment.title || selectedAssessment.filename} • Submitted{' '}
                {formatDate(selectedAssessment.submitted_at)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAssessment(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close assessment details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="rounded border border-slate-200 bg-slate-50 p-2">
              <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-600">
                ORIGINAL IMAGE
              </div>
              <img
                src={resolveApiUrl(selectedAssessment.original_image_url)}
                alt="Original"
                className="max-h-56 w-full rounded object-contain bg-white"
              />
            </div>

            {selectedAssessment.annotated_image_url && (
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-600">
                  YOLO DETECTIONS ({selectedAssessment.total_detections})
                </div>
                <img
                  src={resolveApiUrl(selectedAssessment.annotated_image_url)}
                  alt="Annotated"
                  className="max-h-56 w-full rounded object-contain bg-white"
                />
              </div>
            )}

            {selectedAssessment.overlay_image_url && (
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-600">
                  CHANGE OVERLAY ({selectedAssessment.changed_regions_count} regions)
                </div>
                <img
                  src={resolveApiUrl(selectedAssessment.overlay_image_url)}
                  alt="Change Overlay"
                  className="max-h-56 w-full rounded object-contain bg-white"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2">
              <div className="font-semibold text-slate-900">
                Priority Classification Explanation
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                {selectedAssessment.priority_explanation.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              <div className="pt-1 font-mono text-[11px] text-slate-600">
                Location: {selectedAssessment.location_label} ({selectedAssessment.georef_status})
              </div>
              {selectedAssessment.change_detection_summary && (
                <div className="text-[11px] text-slate-600">
                  Changes: {selectedAssessment.change_detection_summary}
                </div>
              )}
            </div>

            <div className="rounded-md border border-slate-200 bg-white p-3.5 text-xs space-y-3">
              <div className="font-semibold text-slate-900">
                Reviewer Decision &amp; Notes
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Workflow Status
                </label>
                <select
                  value={detailStatus}
                  onChange={(e) =>
                    setDetailStatus(e.target.value as AssessmentStatus)
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Reviewer Notes
                </label>
                <textarea
                  rows={3}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  placeholder="Record verification findings, field dispatch notes, or rejection reason..."
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveDetail()}
                  disabled={isSavingDetail}
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {isSavingDetail ? 'Saving...' : 'Save Review Decision'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
