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

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
