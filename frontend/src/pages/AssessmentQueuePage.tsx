import { useCallback, useEffect, useState } from 'react';
import { AssessmentQueuePanel } from '../components/assessments/AssessmentQueuePanel';
import { fetchAssessments, fetchImages } from '../lib/api';
import type {
  AssessmentRecord,
  AssessmentStatus,
  ImageMetadata,
  PriorityTier,
} from '../types/system';

export function AssessmentQueuePage() {
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [images, setImages] = useState<ImageMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssessmentStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityTier | ''>('');
  const [sortValue, setSortValue] = useState('submitted_at:desc');

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      const [sortBy, sortOrder] = sortValue.split(':') as [
        'submitted_at' | 'priority_score',
        'asc' | 'desc',
      ];
      try {
        const [asmRes, imgRes] = await Promise.all([
          fetchAssessments(
            {
              search,
              status: statusFilter,
              priority: priorityFilter,
              sortBy,
              sortOrder,
            },
            signal,
          ),
          fetchImages(signal),
        ]);
        setAssessments(asmRes.items);
        setImages(imgRes.items);
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Failed to load assessment queue',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [search, statusFilter, priorityFilter, sortValue],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadQueue(controller.signal);
    return () => controller.abort();
  }, [loadQueue]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Disaster Assessment Queue
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Review submitted assessments, inspect AI/GIS evidence, and manage approval workflow.
          </p>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          ENDPOINT: /api/v1/assessments
        </div>
      </div>

      <AssessmentQueuePanel
        assessments={assessments}
        images={images}
        isLoading={isLoading}
        error={error}
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        priorityFilter={priorityFilter}
        onPriorityFilterChange={setPriorityFilter}
        sortValue={sortValue}
        onSortChange={setSortValue}
        onCreated={(rec) => setAssessments((prev) => [rec, ...prev])}
        onUpdated={(rec) =>
          setAssessments((prev) =>
            prev.map((item) =>
              item.assessment_id === rec.assessment_id ? rec : item,
            ),
          )
        }
        onDeleted={(id) =>
          setAssessments((prev) =>
            prev.filter((item) => item.assessment_id !== id),
          )
        }
      />
    </div>
  );
}
