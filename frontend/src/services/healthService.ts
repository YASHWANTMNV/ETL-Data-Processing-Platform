import { apiClient } from './api';
import { HealthCheckResponse } from '../types';

export const healthService = {
  async getHealth(): Promise<HealthCheckResponse> {
    const response = await apiClient.get<HealthCheckResponse>('/health');
    return response.data;
  },
};
