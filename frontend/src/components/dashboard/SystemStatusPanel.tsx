import { Activity, AlertTriangle, CheckCircle2, Clock, Server } from 'lucide-react';
import type { HealthResponse, SystemStatusResponse } from '../../types/system';

interface SystemStatusPanelProps {
  health: HealthResponse | null;
  systemStatus: SystemStatusResponse | null;
  connectionState: 'connecting' | 'connected' | 'error';
  errorMessage: string | null;
  onRetry: () => void;
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins < 60) return `${mins}m ${secs}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function SystemStatusPanel({
  health,
  systemStatus,
  connectionState,
  errorMessage,
  onRetry,
}: SystemStatusPanelProps) {
  if (connectionState === 'error') {
    return (
      <section className="rounded-lg border border-red-200 bg-red-50/70 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="text-sm font-semibold text-red-900">
                Backend API Connection Unavailable
              </h2>
              <p className="mt-1 text-xs text-red-800">
                {errorMessage ||
                  'Unable to reach FastAPI service at /api/v1/health. Ensure the backend server is running on port 8000.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="self-start rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 sm:self-center"
          >
            Retry Connection
          </button>
        </div>
      </section>
    );
  }

  const cards = [
    {
      label: 'Backend Gateway',
      value: health ? health.service : 'Connecting...',
      sub: health ? `Status: ${health.status.toUpperCase()}` : 'Checking /api/v1/health',
      icon: Server,
      accent: health ? 'text-emerald-600' : 'text-slate-400',
    },
    {
      label: 'API Version',
      value: systemStatus ? `v${systemStatus.version}` : '—',
      sub: systemStatus ? `Env: ${systemStatus.environment}` : 'Awaiting telemetry',
      icon: CheckCircle2,
      accent: 'text-sky-600',
    },
    {
      label: 'Service Uptime',
      value: systemStatus ? formatUptime(systemStatus.uptime_seconds) : '—',
      sub: systemStatus ? `State: ${systemStatus.status}` : 'Awaiting telemetry',
      icon: Activity,
      accent: 'text-slate-700',
    },
    {
      label: 'Last Verified',
      value: systemStatus ? formatTimestamp(systemStatus.timestamp) : '—',
      sub: 'Live FastAPI response',
      icon: Clock,
      accent: 'text-slate-600',
    },
  ];

  return (
    <section aria-label="Backend system telemetry">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {card.label}
                </span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-slate-900 truncate">
                {card.value}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500 truncate">
                {card.sub}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
