import { apiClient, API_BASE_URL } from './api';
import { Dataset, DatasetListResponse } from '../types';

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
    datasetName?: string,
    onProgress?: (percent: number) => void
  ): Promise<Dataset> {
    const formData = new FormData();
    formData.append('file', file);
    if (datasetName) {
      formData.append('dataset_name', datasetName);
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

  getRawDownloadUrl(id: string): string {
    return `${API_BASE_URL}/datasets/${id}/download/raw`;
  },

  getProcessedDownloadUrl(id: string): string {
    return `${API_BASE_URL}/datasets/${id}/download/processed`;
  },

  async downloadRaw(id: string, filename: string): Promise<void> {
    const response = await apiClient.get(`/datasets/${id}/download/raw`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  async downloadRawDataset(id: string, filename: string): Promise<void> {
    return this.downloadRaw(id, filename);
  },

  async downloadProcessed(id: string, filename: string): Promise<void> {
    const response = await apiClient.get(`/datasets/${id}/download/processed`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  async downloadProcessedDataset(id: string, filename: string): Promise<void> {
    return this.downloadProcessed(id, filename);
  },
};
