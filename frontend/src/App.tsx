import { useCallback, useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { fetchHealth, fetchSystemStatus } from './lib/api';
import { AgentPipelinesPage } from './pages/AgentPipelinesPage';
import { AssessmentQueuePage } from './pages/AssessmentQueuePage';
import { ChangeDetectionPage } from './pages/ChangeDetectionPage';
import { GeoreferencingPage } from './pages/GeoreferencingPage';
import { ImageInputPage } from './pages/ImageInputPage';
import { ObjectDetectionPage } from './pages/ObjectDetectionPage';
import { OverviewPage } from './pages/OverviewPage';
import { ResponseUnitsPage } from './pages/ResponseUnitsPage';
import type {
  HealthResponse,
  NavSection,
  SystemStatusResponse,
} from './types/system';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedDetectionImageId, setSelectedDetectionImageId] = useState<
    string | null
  >(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusResponse | null>(
    null,
  );
  const [connectionState, setConnectionState] = useState<
    'connecting' | 'connected' | 'error'
  >('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadBackendStatus = useCallback(async (signal?: AbortSignal) => {
    setIsRefreshing(true);
    try {
      const [healthData, statusData] = await Promise.all([
        fetchHealth(signal),
        fetchSystemStatus(signal),
      ]);
      setHealth(healthData);
      setSystemStatus(statusData);
      setConnectionState('connected');
      setErrorMessage(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setConnectionState('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to connect to backend API',
      );
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadBackendStatus(controller.signal);
    return () => controller.abort();
  }, [loadBackendStatus]);

  const handleRefresh = () => {
    void loadBackendStatus();
  };

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      connectionState={connectionState}
      onRefresh={handleRefresh}
      isRefreshing={isRefreshing}
      apiVersion={systemStatus?.version}
      environment={systemStatus?.environment}
    >
      {activeSection === 'overview' ? (
        <OverviewPage
          health={health}
          systemStatus={systemStatus}
          connectionState={connectionState}
          errorMessage={errorMessage}
          onRetry={handleRefresh}
          onOpenImageInput={() => setActiveSection('image-input')}
        />
      ) : activeSection === 'image-input' ? (
        <ImageInputPage
          onSelectForDetection={(imageId) => {
            setSelectedDetectionImageId(imageId);
            setActiveSection('object-detection');
          }}
        />
      ) : activeSection === 'assessments' ? (
        <AssessmentQueuePage />
      ) : activeSection === 'object-detection' ? (
        <ObjectDetectionPage
          initialImageId={selectedDetectionImageId}
          onSendToGeoreferencing={(imageId) => {
            setSelectedDetectionImageId(imageId);
            setActiveSection('georeferencing');
          }}
        />
      ) : activeSection === 'georeferencing' ? (
        <GeoreferencingPage initialImageId={selectedDetectionImageId} />
      ) : activeSection === 'change-detection' ? (
        <ChangeDetectionPage />
      ) : activeSection === 'agents' ? (
        <AgentPipelinesPage />
      ) : activeSection === 'response' ? (
        <ResponseUnitsPage />
      ) : (
        <section className="rounded-lg border border-slate-200 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
            <Layers className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-slate-900">
            Module Not Yet Implemented
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-600">
            This workspace section is part of the GeoResponse architecture and is
            scheduled for implementation in a subsequent phase.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className="mt-4 rounded-md border border-slate-200 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Return to Overview
          </button>
        </section>
      )}
    </AppShell>
  );
}

export default App;
