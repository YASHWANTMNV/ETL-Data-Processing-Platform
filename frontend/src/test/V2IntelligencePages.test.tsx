import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { DataProfilingPage } from '../pages/DataProfilingPage';
import { QualityRulesPage } from '../pages/QualityRulesPage';
import { QualityDashboardPage } from '../pages/QualityDashboardPage';
import { datasetService } from '../services/datasetService';
import { profilingService } from '../services/profilingService';
import { qualityRulesService } from '../services/qualityRulesService';
import { qualityInsightsService } from '../services/qualityInsightsService';

vi.mock('../services/datasetService', () => ({
  datasetService: {
    getDatasets: vi.fn(),
  },
}));

vi.mock('../services/profilingService', () => ({
  profilingService: {
    listDatasetProfiles: vi.fn(),
    getProfileDetail: vi.fn(),
    getProfileColumns: vi.fn(),
    generateProfile: vi.fn(),
    compareProfiles: vi.fn(),
    downloadProfile: vi.fn(),
  },
}));

vi.mock('../services/qualityRulesService', () => ({
  qualityRulesService: {
    listRules: vi.fn(),
    listDatasetResults: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    executeQualityCheck: vi.fn(),
    getFailureInspection: vi.fn(),
    downloadFailures: vi.fn(),
  },
}));

vi.mock('../services/qualityInsightsService', () => ({
  qualityInsightsService: {
    getQualityScore: vi.fn(),
    getQualityHistory: vi.fn(),
    getQualityInsights: vi.fn(),
    compareAssessments: vi.fn(),
    downloadQualityReport: vi.fn(),
  },
}));

const MOCK_DATASET = {
  id: 'ds-1',
  dataset_name: 'Employee',
  original_filename: 'Employee.csv',
  raw_file_path: 'data/raw/Employee.csv',
  processed_file_path: 'data/processed/Employee_clean.csv',
  file_format: 'csv',
  row_count: 100,
  column_count: 4,
  upload_timestamp: '2026-12-08T10:00:00',
  processing_status: 'completed',
};

describe('ETL Platform 2.0 Phase 1 Intelligence Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (datasetService.getDatasets as any).mockResolvedValue({
      items: [MOCK_DATASET],
      total: 1,
      page: 1,
      page_size: 100,
    });
  });

  it('includes Data Profiling, Quality Rules, and Quality Dashboard in Sidebar navigation', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar />
      </MemoryRouter>
    );
    expect(screen.getByText('Data Profiling')).toBeTruthy();
    expect(screen.getByText('Quality Rules')).toBeTruthy();
    expect(screen.getByText('Quality Dashboard')).toBeTruthy();
  });

  it('renders DataProfilingPage with profile metrics', async () => {
    (profilingService.listDatasetProfiles as any).mockResolvedValue({
      profiles: [
        {
          profile_id: 'prof-1',
          dataset_id: 'ds-1',
          profile_type: 'raw',
          source_file_size: 2048,
          total_rows: 100,
          total_columns: 4,
          total_nulls: 2,
          missing_percentage: 0.5,
          duplicate_rows: 1,
          empty_columns_count: 0,
          constant_columns_count: 0,
          sampled: false,
          profile_summary: {
            completeness_percentage: 99.5,
            duplicate_percentage: 1.0,
            datatype_breakdown: { integer: 2, string: 2 },
            candidate_primary_keys: ['emp_id'],
          },
          created_at: '2026-12-08T10:00:00',
        },
      ],
      total: 1,
      page: 1,
      page_size: 30,
    });
    (profilingService.getProfileDetail as any).mockResolvedValue({
      profile_id: 'prof-1',
      dataset_id: 'ds-1',
      profile_type: 'raw',
      source_file_size: 2048,
      total_rows: 100,
      total_columns: 4,
      total_nulls: 2,
      missing_percentage: 0.5,
      duplicate_rows: 1,
      empty_columns_count: 0,
      constant_columns_count: 0,
      sampled: false,
      profile_summary: {
        completeness_percentage: 99.5,
        duplicate_percentage: 1.0,
        datatype_breakdown: { integer: 2, string: 2 },
        candidate_primary_keys: ['emp_id'],
      },
      created_at: '2026-12-08T10:00:00',
      column_profiles: [
        {
          id: 'cp-1',
          profile_id: 'prof-1',
          column_name: 'emp_id',
          inferred_type: 'integer',
          null_count: 0,
          null_percentage: 0,
          unique_count: 100,
          unique_percentage: 100,
          empty_string_count: 0,
          min_value: '1',
          max_value: '100',
          mean_value: 50.5,
          median_value: 50.5,
          std_deviation: 29.0,
          q1_value: 25.0,
          q3_value: 75.0,
          is_constant: false,
          additional_stats: { cardinality: 'unique', is_candidate_key: true },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/profiling']}>
        <Routes>
          <Route path="/profiling" element={<DataProfilingPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Advanced Data Profiling Engine')).toBeTruthy();
      expect(screen.getByText('99.5%')).toBeTruthy();
    });
  });

  it('renders QualityRulesPage and displays configured rule table', async () => {
    (profilingService.listDatasetProfiles as any).mockResolvedValue({
      profiles: [],
      total: 0,
      page: 1,
      page_size: 1,
    });
    (qualityRulesService.listRules as any).mockResolvedValue({
      rules: [
        {
          rule_id: 'r-1',
          dataset_id: 'ds-1',
          rule_name: 'Valid Salary Range',
          column_name: 'salary',
          rule_type: 'RANGE',
          rule_config: { min: 1000, max: 500000 },
          severity: 'CRITICAL',
          enabled: true,
          created_at: '2026-12-08T10:00:00',
          updated_at: '2026-12-08T10:00:00',
        },
      ],
      total: 1,
      page: 1,
      page_size: 200,
    });
    (qualityRulesService.listDatasetResults as any).mockResolvedValue({
      results: [],
      total: 0,
      page: 1,
      page_size: 100,
      latest_assessment: null,
    });

    render(
      <MemoryRouter initialEntries={['/quality-rules']}>
        <Routes>
          <Route path="/quality-rules" element={<QualityRulesPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Configurable Data Quality Rules')).toBeTruthy();
      expect(screen.getByText('Valid Salary Range')).toBeTruthy();
    });
  });

  it('renders QualityDashboardPage with explicit NOT_ASSESSED and weighted score view', async () => {
    (qualityInsightsService.getQualityScore as any).mockResolvedValue({
      dataset_id: 'ds-1',
      dataset_name: 'Employee',
      assessment_status: 'NOT_ASSESSED',
      overall_score: null,
      latest_assessment: null,
      severity_breakdown: [],
      critical_failures: [],
      column_quality: [],
      rule_failures: [],
    });
    (qualityInsightsService.getQualityHistory as any).mockResolvedValue({
      dataset_id: 'ds-1',
      assessments: [],
      total: 0,
    });
    (qualityInsightsService.getQualityInsights as any).mockResolvedValue({
      dataset_id: 'ds-1',
      dataset_name: 'Employee',
      assessment_status: 'NOT_ASSESSED',
      overall_score: null,
      generated_at: '2026-12-08T10:00:00',
      insights: [
        {
          insight_id: 'assessment-missing',
          category: 'rule_failure',
          severity: 'INFO',
          title: 'Dataset Has Not Been Quality Assessed',
          description: 'No rule execution exists yet.',
          recommendation: 'Run a quality check.',
        },
      ],
      recommendations: ['Run a quality check.'],
    });

    render(
      <MemoryRouter initialEntries={['/quality-dashboard']}>
        <Routes>
          <Route path="/quality-dashboard" element={<QualityDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Data Quality Score & Intelligence Dashboard')).toBeTruthy();
      expect(screen.getByText('NOT ASSESSED')).toBeTruthy();
      expect(screen.getByText('Dataset Has Not Been Quality Assessed')).toBeTruthy();
    });
  });
});
