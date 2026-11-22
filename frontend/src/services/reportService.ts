import { apiClient } from './api';
import {
  DataQualityReport,
  ReportListResponse,
  TransformationLog,
} from '../types';

export const reportService = {
  async getReports(params?: {
    page?: number;
    page_size?: number;
    dataset_id?: string;
  }): Promise<ReportListResponse> {
    const response = await apiClient.get<ReportListResponse>('/reports', {
      params,
    });
    return response.data;
  },

  async getReportByRunId(runId: string): Promise<DataQualityReport> {
    const response = await apiClient.get<DataQualityReport>(`/reports/${runId}`);
    return response.data;
  },

  async getTransformationLogs(
    runId: string,
    limit: number = 500
  ): Promise<TransformationLog[]> {
    const response = await apiClient.get<TransformationLog[]>(
      `/reports/${runId}/transformations`,
      { params: { limit } }
    );
    return response.data;
  },

  async downloadJsonReport(runId: string, filename: string): Promise<void> {
    const response = await apiClient.get(`/reports/${runId}/download`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  async downloadCsvTransformations(runId: string, filename: string): Promise<void> {
    const response = await apiClient.get(`/reports/${runId}/download/csv`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },
};
