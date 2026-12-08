import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import App from '../app/App';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { UploadPage } from '../pages/UploadPage';
import { DatasetsPage } from '../pages/DatasetsPage';
import { PipelinesPage } from '../pages/PipelinesPage';
import { ProcessingPage } from '../pages/ProcessingPage';
import { ReportsPage } from '../pages/ReportsPage';

vi.mock('../services/healthService', () => ({
  healthService: {
    getHealth: vi.fn().mockResolvedValue({
      status: 'healthy',
      service: 'ETL Data Processing Platform',
      environment: 'development',
      database: {
        connected: true,
        engine: 'MySQL 8.0',
      },
      storage: {
        status: 'available',
        raw_dir: 'data/raw',
        processed_dir: 'data/processed',
        reports_dir: 'data/reports',
        quarantine_dir: 'data/quarantine',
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
    getDatasetById: vi.fn(),
    uploadDataset: vi.fn(),
    downloadRaw: vi.fn(),
    downloadProcessed: vi.fn(),
  },
}));

vi.mock('../services/pipelineService', () => ({
  pipelineService: {
    getPipelines: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'pipe-missing-val',
          pipeline_name: 'Missing Value Handler',
          description: 'Detects and imputes missing values.',
          module_name: 'missing_values',
          enabled: true,
          execution_order: 1,
          configuration: { numeric_imputation: 'median' },
          created_at: new Date().toISOString(),
        },
      ],
      total: 1,
    }),
    getRuns: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 10,
    }),
    getDatasetRuns: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 10,
    }),
    togglePipeline: vi.fn(),
    processDataset: vi.fn(),
  },
}));

vi.mock('../services/reportService', () => ({
  reportService: {
    getReports: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    }),
    getTransformationLogs: vi.fn().mockResolvedValue([]),
  },
}));

const renderAtRoute = (initialPath: string) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="upload" element={<UploadPage />} />
          <Route path="datasets" element={<DatasetsPage />} />
          <Route path="pipelines" element={<PipelinesPage />} />
          <Route path="processing" element={<ProcessingPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe('ETL Data Platform Navigation & Dedicated Pages', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('renders sidebar navigation items including separate Upload Dataset and all items in image', async () => {
    render(<App />);

    expect(await screen.findByText('ETL Data Platform')).toBeInTheDocument();
    expect(screen.getByText('FOUNDATION v1.0')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Upload Dataset' })).toHaveAttribute('href', '/upload');
    expect(screen.getByRole('link', { name: 'Dataset Registry' })).toHaveAttribute('href', '/datasets');
    expect(screen.getByRole('link', { name: 'Pipeline Registry' })).toHaveAttribute('href', '/pipelines');
    expect(screen.getByRole('link', { name: 'ETL Engine' })).toHaveAttribute('href', '/processing');
    expect(screen.getByRole('link', { name: 'Quality & Audit Reports' })).toHaveAttribute('href', '/reports');
  });

  it('renders dedicated Upload Dataset page at /upload', async () => {
    renderAtRoute('/upload');
    expect(await screen.findByRole('heading', { name: 'Upload Dataset' })).toBeInTheDocument();
    expect(screen.getByText('Local Ingestion Workflow')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload & Register Dataset/i })).toBeInTheDocument();
  });

  it('renders dedicated Dataset Registry page at /datasets', async () => {
    renderAtRoute('/datasets');
    expect(await screen.findByRole('heading', { name: 'Dataset Registry' })).toBeInTheDocument();
    expect(screen.getByText('No datasets found')).toBeInTheDocument();
  });

  it('renders dedicated Pipeline Registry page at /pipelines', async () => {
    renderAtRoute('/pipelines');
    expect(await screen.findByRole('heading', { name: 'Pipeline Registry' })).toBeInTheDocument();
    expect(await screen.findByText('Missing Value Handler')).toBeInTheDocument();
  });

  it('renders dedicated ETL Engine page at /processing', async () => {
    renderAtRoute('/processing');
    expect(await screen.findByRole('heading', { name: 'ETL Engine' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Run ETL Pipeline/i })).toBeInTheDocument();
  });

  it('renders dedicated Quality & Audit Reports page at /reports', async () => {
    renderAtRoute('/reports');
    expect(await screen.findByRole('heading', { name: 'Quality & Audit Reports' })).toBeInTheDocument();
    expect(await screen.findByText('No Quality Reports Available')).toBeInTheDocument();
  });
});
