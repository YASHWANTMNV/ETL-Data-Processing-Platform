import { apiClient } from './api';
import { PipelineRun, PipelineRunListResponse } from '../types';

export const pipelineService = {
  async getRuns(params?: {
    page?: number;
    page_size?: number;
    dataset_id?: string;
    status?: string;
  }): Promise<PipelineRunListResponse> {
    const response = await apiClient.get<PipelineRunListResponse>('/runs', {
      params,
    });
    return response.data;
  },

  async getRunById(runId: string): Promise<PipelineRun> {
    const response = await apiClient.get<PipelineRun>(`/runs/${runId}`);
    return response.data;
  },

  async triggerRun(datasetId: string): Promise<PipelineRun> {
    const response = await apiClient.post<PipelineRun>(
      `/datasets/${datasetId}/runs`,
      { trigger_type: 'manual' }
    );
    return response.data;
  },
};
