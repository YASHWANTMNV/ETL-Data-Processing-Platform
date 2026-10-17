export type DatasetStatus = 'uploaded' | 'validating' | 'processing' | 'completed' | 'failed';
export type RunStatus = 'queued' | 'running' | 'success' | 'failed' | 'cancelled';
export type TaskStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';

export interface Dataset {
  id: string;
  name: string;
  description?: string | null;
  original_filename: string;
  file_size_bytes: number;
  raw_storage_path: string;
  processed_storage_path?: string | null;
  rejected_storage_path?: string | null;
  status: DatasetStatus | string;
  row_count?: number | null;
  column_count?: number | null;
  target_table_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DatasetListResponse {
  items: Dataset[];
  total: number;
  page: number;
  page_size: number;
}

export interface ColumnDefinition {
  name: string;
  data_type: string;
  nullable: boolean;
  sample_values?: any[];
}

export interface SchemaDefinition {
  columns: ColumnDefinition[];
  total_columns: number;
  detected_delimiter: string;
  detected_encoding: string;
  has_header: boolean;
}

export interface DatasetSchemaResponse {
  dataset_id: string;
  version_number: number;
  schema_definition: SchemaDefinition;
  detected_delimiter: string;
  detected_encoding: string;
  has_header: boolean;
  created_at: string;
}

export interface TaskLog {
  id: string;
  run_id: string;
  task_name: string;
  status: TaskStatus | string;
  started_at?: string | null;
  completed_at?: string | null;
  records_processed?: number;
  records_rejected?: number;
  log_excerpt?: string | null;
  created_at: string;
}

export interface PipelineRun {
  id: string;
  dataset_id: string;
  airflow_dag_run_id?: string | null;
  status: RunStatus | string;
  trigger_type: string;
  started_at?: string | null;
  completed_at?: string | null;
  duration_seconds?: number | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
  task_logs?: TaskLog[];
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
  run_id?: string | null;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  duplicate_rows: number;
  missing_values_count: number;
  column_statistics: Record<string, any>;
  validation_rules_applied: Record<string, any>;
  created_at: string;
}

export interface ServiceStatus {
  name: string;
  status: 'connected' | 'unavailable' | 'not_configured' | 'degraded';
  details?: string;
  latency_ms?: number;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  environment: string;
  services: Record<string, ServiceStatus>;
}
