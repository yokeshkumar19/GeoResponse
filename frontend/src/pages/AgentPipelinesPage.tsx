import { useCallback, useEffect, useState } from 'react';
import { AgentPipelinePanel } from '../components/agents/AgentPipelinePanel';
import { fetchImages, fetchOrchestrationHistory } from '../lib/api';
import type { ImageMetadata, OrchestrationRunResponse } from '../types/system';

export function AgentPipelinesPage() {
  const [images, setImages] = useState<ImageMetadata[]>([]);
  const [history, setHistory] = useState<OrchestrationRunResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const [imgRes, histRes] = await Promise.all([
        fetchImages(signal),
        fetchOrchestrationHistory(signal),
      ]);
      setImages(imgRes.items);
      setHistory(histRes.runs);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load pipeline data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleRunCompleted = (run: OrchestrationRunResponse) => {
    setHistory((prev) => [run, ...prev]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Agentic AI Orchestration Pipeline
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Coordinate Detection, Georeferencing, Change Detection, and Resource Allocation agents.
          </p>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          ENDPOINT: /api/v1/agents/orchestrate
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading imagery registry and agent execution history...
        </div>
      ) : (
        <AgentPipelinePanel
          images={images}
          history={history}
          onRunCompleted={handleRunCompleted}
        />
      )}
    </div>
  );
}
