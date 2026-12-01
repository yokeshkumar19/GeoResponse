import { useCallback, useEffect, useState } from 'react';
import { ResponseUnitsPanel } from '../components/response/ResponseUnitsPanel';
import { fetchResponseDashboard } from '../lib/api';
import type { ResponseDashboardResponse } from '../types/system';

export function ResponseUnitsPage() {
  const [dashboard, setDashboard] = useState<ResponseDashboardResponse | null>(
    null,
  );
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      try {
        const res = await fetchResponseDashboard(search, signal);
        setDashboard(res);
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Failed to load response units',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Response Units &amp; Resource Allocation
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Manage response teams, review Assessment Queue requests, and record human-approved allocations.
          </p>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          ENDPOINT: /api/v1/response-units
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {isLoading && !dashboard ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading response units and allocation registry...
        </div>
      ) : dashboard ? (
        <ResponseUnitsPanel
          dashboard={dashboard}
          search={search}
          onSearchChange={setSearch}
          onRefresh={() => void loadDashboard()}
        />
      ) : null}
    </div>
  );
}
