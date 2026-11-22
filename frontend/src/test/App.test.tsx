import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import App from '../app/App';

// Mock healthService to avoid real network call during smoke test
vi.mock('../services/healthService', () => ({
  healthService: {
    getHealth: vi.fn().mockResolvedValue({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '0.1.0',
      environment: 'development',
      services: {
        fastapi: { name: 'FastAPI', status: 'connected' },
        supabase_postgres: { name: 'Supabase PostgreSQL', status: 'connected' },
        supabase_storage: { name: 'Supabase Storage', status: 'connected' },
        etl_worker: { name: 'Python ETL Worker', status: 'connected' },
      },
    }),
  },
}));

vi.mock('../services/datasetService', () => ({
  datasetService: {
    getDatasets: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 10,
    }),
  },
}));

vi.mock('../services/pipelineService', () => ({
  pipelineService: {
    getRuns: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 10,
    }),
  },
}));

describe('Frontend Application Smoke Test', () => {
  it('renders application navigation and brand header without crashing', async () => {
    render(<App />);
    expect(await screen.findByText('Data Platform')).toBeInTheDocument();
    expect(screen.getByText('FOUNDATION v0.1')).toBeInTheDocument();
    expect(screen.getByText('Control Center Overview')).toBeInTheDocument();
    
    // Multiple 'Upload Dataset' elements exist (nav link & quick action button)
    const uploadElements = screen.getAllByText(/Upload Dataset/i);
    expect(uploadElements.length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText('Dataset Registry')).toBeInTheDocument();
  });
});
