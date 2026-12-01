import {
  Compass,
  Cpu,
  GitCompareArrows,
  ImagePlus,
  Layers,
  LayoutDashboard,
  Radio,
  ScanSearch,
  Settings,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { NavSection } from '../../types/system';

interface NavItem {
  id: NavSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: 'Operations' | 'Orchestration' | 'System';
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    group: 'Operations',
  },
  {
    id: 'image-input',
    label: 'Image Input',
    icon: ImagePlus,
    group: 'Operations',
  },
  {
    id: 'assessments',
    label: 'Assessment Queue',
    icon: Layers,
    group: 'Operations',
  },
  {
    id: 'object-detection',
    label: 'Object Detection',
    icon: ScanSearch,
    group: 'Orchestration',
  },
  {
    id: 'georeferencing',
    label: 'Georeferencing',
    icon: Compass,
    group: 'Orchestration',
  },
  {
    id: 'change-detection',
    label: 'Change Detection',
    icon: GitCompareArrows,
    group: 'Orchestration',
  },
  {
    id: 'agents',
    label: 'Agent Pipelines',
    icon: Cpu,
    group: 'Orchestration',
  },
  {
    id: 'response',
    label: 'Response Units',
    icon: Radio,
    group: 'Orchestration',
  },
  {
    id: 'settings',
    label: 'System Settings',
    icon: Settings,
    group: 'System',
  },
];

const GROUPS: Array<NavItem['group']> = ['Operations', 'Orchestration', 'System'];

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  apiVersion?: string;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  apiVersion,
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-300 border-r border-slate-800/90">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 border border-slate-700/80 text-sky-400">
            <Compass className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-slate-100">
              GeoResponse
            </div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Disaster Intel
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group);
          return (
            <div key={group}>
              <div className="px-2.5 mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {group}
              </div>
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-slate-800/90 text-white shadow-xs ring-1 ring-slate-700/80'
                            : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                        }`}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? 'text-sky-400'
                                : 'text-slate-500 group-hover:text-slate-300'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge && (
                          <span className="ml-2 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 ring-1 ring-slate-800">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Footer Metadata */}
      <div className="border-t border-slate-800/80 px-4 py-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono">FOUNDATION</span>
          <span className="font-mono text-slate-400">
            {apiVersion ? `v${apiVersion}` : 'v0.1.0'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
