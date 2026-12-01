import { Menu, RefreshCw } from 'lucide-react';
import type { NavSection } from '../../types/system';

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Operational Overview',
  'image-input': 'Image Input & Location Tagging',
  'object-detection': 'Object Detection Agent',
  georeferencing: 'Georeferencing Agent',
  'change-detection': 'Multi-Temporal Change Detection',
  assessments: 'Assessment Queue',
  agents: 'Agent Pipelines',
  response: 'Response Units',
};

interface TopBarProps {
  activeSection: NavSection;
  onOpenMobileMenu: () => void;
  connectionState: 'connecting' | 'connected' | 'error';
  onRefresh: () => void;
  isRefreshing: boolean;
  environment?: string;
}

export function TopBar({
  activeSection,
  onOpenMobileMenu,
  connectionState,
  onRefresh,
  isRefreshing,
  environment,
}: TopBarProps) {
  const statusConfig = {
    connected: {
      dot: 'bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      label: 'API Connected',
    },
    connecting: {
      dot: 'bg-amber-500 animate-pulse',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      label: 'Connecting...',
    },
    error: {
      dot: 'bg-red-600',
      badge: 'bg-red-50 text-red-800 border-red-200',
      label: 'API Unreachable',
    },
  }[connectionState];

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {SECTION_TITLES[activeSection]}
          </h1>
          {environment && (
            <span className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] uppercase text-slate-600">
              {environment}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium ${statusConfig.badge}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusConfig.dot}`} aria-hidden="true" />
          <span>{statusConfig.label}</span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Sync backend connectivity"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors"
          title="Refresh backend connectivity"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Sync</span>
        </button>
      </div>
    </header>
  );
}
