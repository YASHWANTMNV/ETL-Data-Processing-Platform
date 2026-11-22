export type DatasetStatus = 'uploaded' | 'processing' | 'completed' | 'failed';
export type RunStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface Dataset {
  id: string;
  dataset_name: string;
  original_filename: string;
  raw_file_path: string;
  processed_file_path?: string | null;
  file_format: string; // 'csv' | 'xlsx'
  row_count?: number | null;
  column_count?: number | null;
  upload_timestamp: string;
  processing_status: DatasetStatus | string;
}

export interface DatasetListResponse {
  items: Dataset[];
  total: number;
  page: number;
  page_size: number;
}

export interface Pipeline {
  id: string;
  pipeline_name: string;
  description?: string | null;
  module_name: string;
  enabled: boolean;
  execution_order: number;
  configuration?: Record<string, any> | null;
  created_at: string;
}

export interface PipelineListResponse {
  items: Pipeline[];
  total: number;
}

export interface PipelineRunDetail {
  id: string;
  run_id: string;
  pipeline_id: string;
  pipeline_name?: string | null;
  detected_count: number;
  modified_count: number;
  removed_count: number;
  flagged_count: number;
  execution_status: string; // 'success' | 'failed' | 'skipped'
  execution_details?: Record<string, any> | null;
}

export interface PipelineRun {
  id: string;
  dataset_id: string;
  dataset_name?: string | null;
  status: RunStatus | string;
  started_at?: string | null;
  completed_at?: string | null;
  execution_duration?: number | null;
  error_message?: string | null;
  details: PipelineRunDetail[];
}

export interface PipelineRunListResponse {
  items: PipelineRun[];
  total: number;
  page: number;
  page_size: number;
}

export interface DataQualityReport {
  id: string;
  dataset_id: string;
  run_id: string;
  dataset_name?: string | null;
  original_rows: number;
  final_rows: number;
  original_columns: number;
  final_columns: number;
  missing_values_detected: number;
  duplicates_detected: number;
  invalid_values_detected: number;
  outliers_detected: number;
  quality_summary?: Record<string, any> | null;
  report_path?: string | null;
  created_at: string;
}

export interface ReportListResponse {
  items: DataQualityReport[];
  total: number;
  page: number;
  page_size: number;
}

export interface TransformationLog {
  id: string;
  dataset_id: string;
  run_id: string;
  pipeline_id: string;
  column_name: string;
  row_identifier: string;
  original_value?: string | null;
  corrected_value?: string | null;
  transformation_reason: string;
  created_at: string;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  environment: string;
  database: {
    connected: boolean;
    engine: string;
  };
  storage: {
    status: string;
    raw_dir: string;
    processed_dir: string;
    reports_dir: string;
    quarantine_dir: string;
  };
}
