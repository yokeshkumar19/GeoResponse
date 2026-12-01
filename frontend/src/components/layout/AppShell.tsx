import { useState, type ReactNode } from 'react';
import type { NavSection } from '../../types/system';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  connectionState: 'connecting' | 'connected' | 'error';
  onRefresh: () => void;
  isRefreshing: boolean;
  apiVersion?: string;
  environment?: string;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  connectionState,
  onRefresh,
  isRefreshing,
  apiVersion,
  environment,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-slate-900 focus:px-3 focus:py-2 focus:text-xs font-semibold text-white"
      >
        Skip to main content
      </a>
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        apiVersion={apiVersion}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopBar
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileOpen(true)}
          connectionState={connectionState}
          onRefresh={onRefresh}
          isRefreshing={isRefreshing}
          environment={environment}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 focus:outline-none">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
