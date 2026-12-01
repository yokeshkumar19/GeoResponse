import { ImagePlus } from 'lucide-react';
import type { HealthResponse, SystemStatusResponse } from '../types/system';
import { ModuleReadinessGrid } from '../components/dashboard/ModuleReadinessGrid';
import { SectorMapPlaceholder } from '../components/dashboard/SectorMapPlaceholder';
import { SystemStatusPanel } from '../components/dashboard/SystemStatusPanel';

interface OverviewPageProps {
  health: HealthResponse | null;
  systemStatus: SystemStatusResponse | null;
  connectionState: 'connecting' | 'connected' | 'error';
  errorMessage: string | null;
  onRetry: () => void;
  onOpenImageInput: () => void;
}

export function OverviewPage({
  health,
  systemStatus,
  connectionState,
  errorMessage,
  onRetry,
  onOpenImageInput,
}: OverviewPageProps) {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Command &amp; Assessment Foundation
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            Real-time backend connectivity, geospatial workspace frame, and subsystem readiness.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:block font-mono text-[11px] text-slate-500">
            ENDPOINT: /api/v1/system/status
          </div>
          <button
            type="button"
            onClick={onOpenImageInput}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Open Image Input</span>
          </button>
        </div>
      </div>

      {/* Real Backend Telemetry Cards */}
      <SystemStatusPanel
        health={health}
        systemStatus={systemStatus}
        connectionState={connectionState}
        errorMessage={errorMessage}
        onRetry={onRetry}
      />

      {/* Main Geospatial Viewport + Module Readiness */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <SectorMapPlaceholder />
        </div>
        <div className="xl:col-span-5">
          <ModuleReadinessGrid
            modules={systemStatus?.modules ?? []}
            isLoading={connectionState === 'connecting'}
          />
        </div>
      </div>
    </div>
  );
}
