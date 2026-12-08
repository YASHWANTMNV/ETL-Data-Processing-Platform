import { apiClient } from './api';
import {
  AssessmentComparisonResponse,
  QualityHistoryResponse,
  QualityInsightsResponse,
  QualityScoreResponse,
} from '../types';

export const qualityInsightsService = {
  getQualityScore: async (
    datasetId: string,
    targetType?: 'raw' | 'processed'
  ): Promise<QualityScoreResponse> => {
    const response = await apiClient.get<QualityScoreResponse>(
      `/datasets/${datasetId}/quality-score`,
      { params: targetType ? { target_type: targetType } : undefined }
    );
    return response.data;
  },

  getQualityHistory: async (datasetId: string, limit: number = 50): Promise<QualityHistoryResponse> => {
    const response = await apiClient.get<QualityHistoryResponse>(
      `/datasets/${datasetId}/quality-history`,
      { params: { limit } }
    );
    return response.data;
  },

  compareAssessments: async (
    baselineId: string,
    comparisonId: string
  ): Promise<AssessmentComparisonResponse> => {
    const response = await apiClient.get<AssessmentComparisonResponse>(
      '/quality-assessments/compare',
      { params: { baseline_id: baselineId, comparison_id: comparisonId } }
    );
    return response.data;
  },

  getQualityInsights: async (
    datasetId: string,
    params?: { profile_id?: string; assessment_id?: string }
  ): Promise<QualityInsightsResponse> => {
    const response = await apiClient.get<QualityInsightsResponse>(
      `/datasets/${datasetId}/quality-insights`,
      { params }
    );
    return response.data;
  },

  downloadQualityReport: async (datasetId: string, format: 'json' | 'csv'): Promise<void> => {
    const response = await apiClient.get(`/datasets/${datasetId}/quality-report`, {
      params: { format },
      responseType: 'blob',
    });
    const blob = new Blob([response.data], {
      type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json',
    });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.setAttribute('download', `quality_report_${datasetId}.${format}`);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
  },
};
