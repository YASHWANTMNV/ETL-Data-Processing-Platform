import { apiClient } from './api';
import {
  Pipeline,
  PipelineListResponse,
  PipelineRun,
  PipelineRunListResponse,
} from '../types';

export const pipelineService = {
  async getPipelines(): Promise<PipelineListResponse> {
    const response = await apiClient.get<PipelineListResponse>('/pipelines');
    return response.data;
  },

  async getPipelineById(id: string): Promise<Pipeline> {
    const response = await apiClient.get<Pipeline>(`/pipelines/${id}`);
    return response.data;
  },

  async togglePipeline(
    id: string,
    enabled?: boolean,
    configuration?: Record<string, any>
  ): Promise<Pipeline> {
    const response = await apiClient.put<Pipeline>(`/pipelines/${id}/toggle`, {
      enabled,
      configuration,
    });
    return response.data;
  },

  async processDataset(datasetId: string): Promise<PipelineRun> {
    const response = await apiClient.post<PipelineRun>(
      `/datasets/${datasetId}/process`
    );
    return response.data;
  },

  async getRuns(params?: {
    page?: number;
    page_size?: number;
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

  async getDatasetRuns(
    datasetId: string,
    params?: { page?: number; page_size?: number }
  ): Promise<PipelineRunListResponse> {
    const response = await apiClient.get<PipelineRunListResponse>(
      `/datasets/${datasetId}/runs`,
      { params }
    );
    return response.data;
  },
};
