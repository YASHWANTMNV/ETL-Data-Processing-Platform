import { apiClient } from './api';
import {
  ExecuteQualityCheckResponse,
  QualityRule,
  QualityRuleCreatePayload,
  QualityRuleListResponse,
  QualityRuleResultListResponse,
  QualityRuleUpdatePayload,
  RuleFailureInspectionResponse,
} from '../types';

export const qualityRulesService = {
  createRule: async (payload: QualityRuleCreatePayload): Promise<QualityRule> => {
    const response = await apiClient.post<QualityRule>('/quality-rules', payload);
    return response.data;
  },

  listRules: async (params?: {
    dataset_id?: string;
    include_global?: boolean;
    severity?: string;
    rule_type?: string;
    enabled?: boolean;
    search?: string;
    page?: number;
    page_size?: number;
  }): Promise<QualityRuleListResponse> => {
    const response = await apiClient.get<QualityRuleListResponse>('/quality-rules', { params });
    return response.data;
  },

  updateRule: async (ruleId: string, payload: QualityRuleUpdatePayload): Promise<QualityRule> => {
    const response = await apiClient.put<QualityRule>(`/quality-rules/${ruleId}`, payload);
    return response.data;
  },

  deleteRule: async (ruleId: string): Promise<void> => {
    await apiClient.delete(`/quality-rules/${ruleId}`);
  },

  executeQualityCheck: async (
    datasetId: string,
    payload: {
      target_type: 'raw' | 'processed';
      include_global_rules?: boolean;
      rule_ids?: string[];
    }
  ): Promise<ExecuteQualityCheckResponse> => {
    const response = await apiClient.post<ExecuteQualityCheckResponse>(
      `/datasets/${datasetId}/quality-check`,
      payload
    );
    return response.data;
  },

  listDatasetResults: async (
    datasetId: string,
    params?: { target_type?: 'raw' | 'processed'; page?: number; page_size?: number }
  ): Promise<QualityRuleResultListResponse> => {
    const response = await apiClient.get<QualityRuleResultListResponse>(
      `/datasets/${datasetId}/quality-results`,
      { params }
    );
    return response.data;
  },

  getFailureInspection: async (
    resultId: string,
    limit: number = 100
  ): Promise<RuleFailureInspectionResponse> => {
    const response = await apiClient.get<RuleFailureInspectionResponse>(
      `/quality-results/${resultId}/failures`,
      { params: { format: 'json', limit } }
    );
    return response.data;
  },

  downloadFailures: async (resultId: string, format: 'csv' | 'json'): Promise<void> => {
    const response = await apiClient.get(`/quality-results/${resultId}/failures`, {
      params: { format, download: true },
      responseType: 'blob',
    });
    const blob = new Blob([response.data], {
      type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json',
    });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.setAttribute('download', `rule_failures_${resultId}.${format}`);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
  },
};
