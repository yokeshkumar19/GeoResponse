import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import App from './App';

describe('GeoResponse Dashboard', () => {
  it('renders operational overview and accessible navigation', async () => {
    const mockFetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/health')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: 'ok',
              service: 'GeoResponse API',
              version: '0.1.0',
              environment: 'test',
              timestamp: '2026-12-01T00:00:00Z',
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            status: 'operational',
            service: 'GeoResponse API',
            version: '0.1.0',
            environment: 'test',
            uptime_seconds: 12.5,
            timestamp: '2026-12-01T00:00:00Z',
            modules: [
              {
                id: 'core-api',
                name: 'Core API Gateway',
                description: 'FastAPI service',
                state: 'ready',
              },
            ],
          }),
          { status: 200 },
        ),
      );
    });

    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getByText('Operational Overview')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API Connected')).toBeInTheDocument();
    });

    expect(screen.getByText('Core API Gateway')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
