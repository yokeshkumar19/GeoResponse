import type { ModuleReadiness } from '../../types/system';

interface ModuleReadinessGridProps {
  modules: ModuleReadiness[];
  isLoading: boolean;
}

export function ModuleReadinessGrid({
  modules,
  isLoading,
}: ModuleReadinessGridProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Platform Architecture Readiness
          </h2>
          <p className="text-xs text-slate-500">
            Live module registry reported by the FastAPI backend
          </p>
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          {modules.length} modules
        </span>
      </div>

      {isLoading && modules.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          Loading module registry from backend...
        </div>
      ) : modules.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          No module telemetry available while backend is disconnected.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {modules.map((mod) => {
            const isReady = mod.state === 'ready';
            return (
              <div
                key={mod.id}
                className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">
                      {mod.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      #{mod.id}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{mod.description}</p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium uppercase sm:self-center ${
                    isReady
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isReady ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {mod.state}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
