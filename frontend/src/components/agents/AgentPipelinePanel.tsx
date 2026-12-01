import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  History,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { runAgentOrchestration } from '../../lib/api';
import type {
  AgentStatus,
  ImageMetadata,
  OrchestrationRunResponse,
  ResourceInventory,
} from '../../types/system';

interface AgentPipelinePanelProps {
  images: ImageMetadata[];
  history: OrchestrationRunResponse[];
  onRunCompleted: (run: OrchestrationRunResponse) => void;
}

const STATUS_BADGE: Record<AgentStatus, string> = {
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  completed_with_warnings: 'border-amber-200 bg-amber-50 text-amber-800',
  failed: 'border-red-200 bg-red-50 text-red-800',
  skipped: 'border-slate-200 bg-slate-100 text-slate-600',
  running: 'border-sky-200 bg-sky-50 text-sky-800',
  pending: 'border-slate-200 bg-slate-50 text-slate-500',
};

const TIER_BADGE: Record<'High' | 'Medium' | 'Low', string> = {
  High: 'border-red-200 bg-red-50 text-red-800',
  Medium: 'border-amber-200 bg-amber-50 text-amber-800',
  Low: 'border-slate-200 bg-slate-50 text-slate-700',
};

export function AgentPipelinePanel({
  images,
  history,
  onRunCompleted,
}: AgentPipelinePanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    images.slice(0, 2).map((i) => i.id),
  );
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');
  const [resources, setResources] = useState<ResourceInventory>({
    rescue_teams: 4,
    medical_units: 2,
    heavy_machinery: 1,
    emergency_vehicles: 3,
  });

  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<OrchestrationRunResponse | null>(
    history[0] ?? null,
  );
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);

  const toggleImageSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleRun = async () => {
    if (selectedIds.length === 0) {
      setError('Select at least one uploaded area image to assess.');
      return;
    }
    setIsRunning(true);
    setError(null);
    try {
      const run = await runAgentOrchestration({
        target_image_ids: selectedIds,
        before_image_id: beforeId || null,
        after_image_id: afterId || null,
        confidence_threshold: 0.25,
        change_sensitivity: 0.5,
        resources,
      });
      setActiveRun(run);
      onRunCompleted(run);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orchestration failed.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuration & Resource Constraints */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs sm:p-5 space-y-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Target Area Images */}
          <div className="lg:col-span-5 space-y-2">
            <div className="text-xs font-semibold text-slate-900">
              1. Select Target Area Images ({selectedIds.length} selected)
            </div>
            {images.length === 0 ? (
              <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                No uploaded images available. Upload images in Image Input first.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200">
                {images.map((img) => {
                  const checked = selectedIds.includes(img.id);
                  return (
                    <label
                      key={img.id}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleImageSelection(img.id)}
                        className="rounded border-slate-300 text-slate-900"
                      />
                      <span className="truncate font-medium text-slate-800">
                        {img.title || img.filename}
                      </span>
                      <span className="ml-auto font-mono text-[10px] text-slate-400">
                        {img.latitude !== null ? 'GPS/Map' : 'No GPS'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Optional Before/After Pair */}
          <div className="lg:col-span-3 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900">
              2. Change Pair <span className="font-normal text-slate-400">(optional)</span>
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                BEFORE Image
              </label>
              <select
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">None (skip change detection)</option>
                {images.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.title || img.filename}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                AFTER Image
              </label>
              <select
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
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

          {/* Available Resource Inventory */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900">
              3. Available Response Resources
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['rescue_teams', 'Rescue Teams'],
                  ['medical_units', 'Medical Units'],
                  ['heavy_machinery', 'Heavy Machinery'],
                  ['emergency_vehicles', 'Emergency Vehicles'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={resources[key]}
                    onChange={(e) =>
                      setResources((prev) => ({
                        ...prev,
                        [key]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="text-xs text-slate-500">
            Deterministic multi-agent pipeline: Image Analysis &rarr; Geospatial &rarr; Change Detection &rarr; Planning &rarr; Resource Allocation
          </span>
          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning || selectedIds.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{isRunning ? 'Orchestrating Agents...' : 'Run Agentic Orchestration'}</span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {activeRun && (
        <>
          {/* Human Review Advisory Banner */}
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <div className="font-semibold">Human-in-the-Loop Verification Required</div>
              <p className="mt-0.5 text-amber-900">{activeRun.report.disclaimer}</p>
            </div>
          </div>

          {/* Agent Pipeline Execution Traces */}
          <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Agent Execution Pipeline (Run #{activeRun.run_id})
                </h3>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {activeRun.agent_traces.length} agents executed
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {activeRun.agent_traces.map((trace) => {
                const isExpanded = expandedAgentId === trace.agent_id;
                return (
                  <div key={trace.agent_id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {trace.agent_name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${STATUS_BADGE[trace.status]}`}
                          >
                            {trace.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {trace.responsibility}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {trace.duration_ms} ms
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAgentId(isExpanded ? null : trace.agent_id)
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          <span>Inspect I/O</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] md:grid-cols-2">
                        <div>
                          <div className="font-mono font-semibold text-slate-700 mb-1">
                            Input Received
                          </div>
                          <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-[10px] text-slate-700">
                            {JSON.stringify(trace.input_summary, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <div className="font-mono font-semibold text-slate-700 mb-1">
                            Output Generated
                          </div>
                          <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-[10px] text-slate-700">
                            {JSON.stringify(trace.output_summary, null, 2)}
                          </pre>
                        </div>

                        {(trace.errors.length > 0 ||
                          trace.missing_information.length > 0 ||
                          trace.uncertainties.length > 0) && (
                          <div className="md:col-span-2 space-y-1.5 border-t border-slate-200 pt-2">
                            {trace.errors.map((e, i) => (
                              <div key={i} className="text-red-700">
                                <strong>Error:</strong> {e}
                              </div>
                            ))}
                            {trace.missing_information.map((m, i) => (
                              <div key={i} className="text-amber-800">
                                <strong>Missing Info:</strong> {m}
                              </div>
                            ))}
                            {trace.uncertainties.map((u, i) => (
                              <div key={i} className="text-slate-700">
                                <strong>Uncertainty:</strong> {u}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Final Structured Response Report */}
          <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
            <div className="border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Final Advisory Response Report
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                {activeRun.report.situation_summary}
              </p>
            </div>

            <div className="space-y-5 p-4">
              {/* Resource Shortages & Summary */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-900">
                    Supporting Evidence &amp; Observed Changes
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {activeRun.report.supporting_evidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-900">
                    Identified Resource Shortages
                  </div>
                  {Object.keys(activeRun.report.identified_shortages).length === 0 ? (
                    <div className="flex items-center gap-1.5 text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>No shortages within current estimated requirements.</span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(activeRun.report.identified_shortages).map(
                        ([k, v]) => (
                          <span
                            key={k}
                            className="rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] text-red-800"
                          >
                            {k.replace(/_/g, ' ')}: -{v}
                          </span>
                        ),
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Prioritized Areas Table */}
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Area / Image</th>
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Objects</th>
                      <th className="px-3 py-2">Geolocation</th>
                      <th className="px-3 py-2">Allocated Resources</th>
                      <th className="px-3 py-2">Unmet Needs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeRun.report.recommended_priorities.map((area) => (
                      <tr key={area.image_id} className="align-top">
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900">
                            {area.title || area.filename}
                          </div>
                          <ul className="mt-1 list-disc pl-4 text-[11px] text-slate-500">
                            {area.priority_rationale.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${TIER_BADGE[area.priority_tier]}`}
                          >
                            {area.priority_tier} ({area.priority_score})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700">
                          P:{area.people_count} V:{area.vehicle_count} B:
                          {area.building_count}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-700">
                          <div>{area.georef_status}</div>
                          {area.coordinates && (
                            <div className="font-mono text-slate-500">
                              {area.coordinates[0].toFixed(5)},{' '}
                              {area.coordinates[1].toFixed(5)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-emerald-800">
                          {Object.entries(area.allocated_resources)
                            .filter(([, v]) => v > 0)
                            .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
                            .join(', ') || 'None'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-red-700">
                          {Object.entries(area.unmet_needs)
                            .filter(([, v]) => v > 0)
                            .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
                            .join(', ') || 'None'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Uncertainties & Conflicts Requiring Human Review */}
              <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>Uncertainties &amp; Missing Data Requiring Human Verification</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-amber-900">
                  {activeRun.report.uncertainties_requiring_human_review.map(
                    (u, i) => (
                      <li key={i}>{u}</li>
                    ),
                  )}
                </ul>
              </div>
            </div>
          </section>

          {/* Execution History */}
          {history.length > 1 && (
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2">
                <History className="h-3.5 w-3.5 text-slate-500" />
                <span>Recent Execution History</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {history.map((h) => (
                  <button
                    key={h.run_id}
                    type="button"
                    onClick={() => setActiveRun(h)}
                    className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      activeRun.run_id === h.run_id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    #{h.run_id} ({h.report.recommended_priorities.length} areas)
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
