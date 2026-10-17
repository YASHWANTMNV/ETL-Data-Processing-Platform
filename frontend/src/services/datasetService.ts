import { apiClient } from './api';
import {
  Dataset,
  DatasetListResponse,
  DatasetSchemaResponse,
  DataQualityReport,
} from '../types';

export const datasetService = {
  async getDatasets(params?: {
    page?: number;
    page_size?: number;
    status?: string;
    search?: string;
  }): Promise<DatasetListResponse> {
    const response = await apiClient.get<DatasetListResponse>('/datasets', {
      params,
    });
    return response.data;
  },

  async getDatasetById(id: string): Promise<Dataset> {
    const response = await apiClient.get<Dataset>(`/datasets/${id}`);
    return response.data;
  },

  async uploadDataset(
    file: File,
    name: string,
    description?: string,
    onProgress?: (percent: number) => void
  ): Promise<Dataset> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    if (description) {
      formData.append('description', description);
    }

    const response = await apiClient.post<Dataset>('/datasets/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const percentCompleted = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total
          );
          onProgress(percentCompleted);
        }
      },
    });

    return response.data;
  },

  async getDatasetSchema(id: string): Promise<DatasetSchemaResponse> {
    const response = await apiClient.get<DatasetSchemaResponse>(
      `/datasets/${id}/schema`
    );
    return response.data;
  },

  async getDatasetQuality(id: string): Promise<DataQualityReport> {
    const response = await apiClient.get<DataQualityReport>(
      `/datasets/${id}/quality`
    );
    return response.data;
  },
};
