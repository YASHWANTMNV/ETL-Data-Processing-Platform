import { apiClient } from './api';
import {
  ColumnProfileListResponse,
  DatasetProfileDetail,
  DatasetProfileListResponse,
  ProfileComparisonResponse,
} from '../types';

export const profilingService = {
  generateProfile: async (
    datasetId: string,
    profileType: 'raw' | 'processed' = 'raw',
    runId?: string
  ): Promise<DatasetProfileDetail> => {
    const response = await apiClient.post<DatasetProfileDetail>(
      `/datasets/${datasetId}/profile`,
      { profile_type: profileType, run_id: runId ?? null }
    );
    return response.data;
  },

  listDatasetProfiles: async (
    datasetId: string,
    params?: { profile_type?: 'raw' | 'processed'; page?: number; page_size?: number }
  ): Promise<DatasetProfileListResponse> => {
    const response = await apiClient.get<DatasetProfileListResponse>(
      `/datasets/${datasetId}/profiles`,
      { params }
    );
    return response.data;
  },

  getProfileDetail: async (profileId: string): Promise<DatasetProfileDetail> => {
    const response = await apiClient.get<DatasetProfileDetail>(`/profiles/${profileId}`);
    return response.data;
  },

  getProfileColumns: async (
    profileId: string,
    params?: { inferred_type?: string; search?: string }
  ): Promise<ColumnProfileListResponse> => {
    const response = await apiClient.get<ColumnProfileListResponse>(
      `/profiles/${profileId}/columns`,
      { params }
    );
    return response.data;
  },

  compareProfiles: async (
    baselineProfileId: string,
    comparisonProfileId: string
  ): Promise<ProfileComparisonResponse> => {
    const response = await apiClient.post<ProfileComparisonResponse>('/profiles/compare', {
      baseline_profile_id: baselineProfileId,
      comparison_profile_id: comparisonProfileId,
    });
    return response.data;
  },

  downloadProfile: async (profileId: string, format: 'json' | 'csv'): Promise<void> => {
    const response = await apiClient.get(`/profiles/${profileId}/download`, {
      params: { format },
      responseType: 'blob',
    });
    const blob = new Blob([response.data], {
      type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json',
    });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.setAttribute('download', `profile_${profileId}.${format}`);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
  },
};
