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


// ============================================================================
// ETL Platform 2.0 - Phase 1A: Data Profiling Types
// ============================================================================

export interface HistogramBin {
  range: string;
  start: number;
  end: number;
  count: number;
}

export interface TopValueItem {
  value: string;
  count: number;
  percentage: number;
}

export interface ColumnProfileAdditionalStats {
  cardinality?: string;
  populated_count?: number;
  unique_vs_total_rows_percentage?: number;
  is_candidate_key?: boolean;
  sample_values?: (string | null)[];
  iqr?: number;
  histogram?: HistogramBin[];
  top_values?: TopValueItem[];
  date_range_days?: number;
  min_length?: number;
  max_length?: number;
  avg_length?: number;
  leading_trailing_whitespace_count?: number;
  invalid_pattern_count?: number;
  invalid_pattern_samples?: string[];
  mixed_type_warning?: string;
  [key: string]: unknown;
}

export interface ColumnProfile {
  id: string;
  profile_id: string;
  column_name: string;
  inferred_type: string;
  null_count: number;
  null_percentage: number;
  unique_count: number;
  unique_percentage: number;
  empty_string_count: number;
  min_value?: string | null;
  max_value?: string | null;
  mean_value?: number | null;
  median_value?: number | null;
  std_deviation?: number | null;
  q1_value?: number | null;
  q3_value?: number | null;
  is_constant: boolean;
  additional_stats?: ColumnProfileAdditionalStats | null;
}

export interface DatasetProfileSummary {
  completeness_percentage?: number;
  duplicate_percentage?: number;
  datatype_breakdown?: Record<string, number>;
  empty_columns?: string[];
  constant_columns?: string[];
  high_null_columns?: { column_name: string; null_percentage: number }[];
  candidate_primary_keys?: string[];
  composite_key_suggestions?: string[][];
  memory_usage_bytes?: number;
}

export interface DatasetProfile {
  profile_id: string;
  dataset_id: string;
  run_id?: string | null;
  profile_type: 'raw' | 'processed';
  source_file_size: number;
  total_rows: number;
  total_columns: number;
  total_nulls: number;
  missing_percentage: number;
  duplicate_rows: number;
  empty_columns_count: number;
  constant_columns_count: number;
  sampled: boolean;
  sampling_methodology?: string | null;
  profile_summary?: DatasetProfileSummary | null;
  created_at: string;
}

export interface DatasetProfileDetail extends DatasetProfile {
  column_profiles: ColumnProfile[];
}

export interface DatasetProfileListResponse {
  profiles: DatasetProfile[];
  total: number;
  page: number;
  page_size: number;
}

export interface ColumnProfileListResponse {
  profile_id: string;
  columns: ColumnProfile[];
  total: number;
}

export interface ColumnComparisonItem {
  column_name: string;
  status: 'matched' | 'added' | 'removed' | 'type_changed';
  baseline_type?: string | null;
  comparison_type?: string | null;
  baseline_null_pct?: number | null;
  comparison_null_pct?: number | null;
  null_pct_delta?: number | null;
  baseline_unique_count?: number | null;
  comparison_unique_count?: number | null;
  unique_count_delta?: number | null;
  baseline_mean?: number | null;
  comparison_mean?: number | null;
}

export interface ProfileComparisonResponse {
  baseline_profile: DatasetProfile;
  comparison_profile: DatasetProfile;
  comparable: boolean;
  comparability_warnings: string[];
  dataset_deltas: {
    rows_delta: number;
    columns_delta: number;
    nulls_delta: number;
    missing_percentage_delta: number;
    completeness_delta: number;
    duplicate_rows_delta: number;
    empty_columns_delta: number;
    constant_columns_delta: number;
    shared_columns_count: number;
    added_columns: string[];
    removed_columns: string[];
  };
  column_comparisons: ColumnComparisonItem[];
}


// ============================================================================
// ETL Platform 2.0 - Phase 1B & 1C: Quality Rules, Scoring & Insights Types
// ============================================================================

export type QualityRuleType =
  | 'NOT_NULL'
  | 'UNIQUE'
  | 'RANGE'
  | 'REGEX'
  | 'DATA_TYPE'
  | 'MIN_LENGTH'
  | 'MAX_LENGTH'
  | 'ALLOWED_VALUES';

export type QualitySeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export interface QualityRule {
  rule_id: string;
  dataset_id?: string | null;
  rule_name: string;
  column_name: string;
  rule_type: QualityRuleType;
  rule_config?: Record<string, unknown> | null;
  severity: QualitySeverity;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface QualityRuleCreatePayload {
  dataset_id?: string | null;
  rule_name: string;
  column_name: string;
  rule_type: QualityRuleType;
  rule_config?: Record<string, unknown>;
  severity: QualitySeverity;
  enabled?: boolean;
}

export interface QualityRuleUpdatePayload {
  rule_name?: string;
  column_name?: string;
  rule_type?: QualityRuleType;
  rule_config?: Record<string, unknown>;
  severity?: QualitySeverity;
  enabled?: boolean;
}

export interface QualityRuleListResponse {
  rules: QualityRule[];
  total: number;
  page: number;
  page_size: number;
}

export interface FailureSampleItem {
  row_index: number;
  column_name: string;
  value: string | null;
  record_preview?: Record<string, unknown>;
  record?: Record<string, unknown>;
}

export interface QualityRuleResult {
  result_id: string;
  rule_id: string;
  dataset_id: string;
  profile_id?: string | null;
  run_id?: string | null;
  assessment_id?: string | null;
  target_type: 'raw' | 'processed';
  total_evaluated: number;
  passed_count: number;
  failed_count: number;
  pass_percentage: number;
  failure_percentage: number;
  execution_status: 'success' | 'error' | 'skipped';
  execution_message?: string | null;
  failed_samples?: {
    count: number;
    truncated: boolean;
    samples: FailureSampleItem[];
  } | null;
  execution_duration: number;
  executed_at: string;
  rule_name?: string | null;
  column_name?: string | null;
  rule_type?: QualityRuleType | null;
  severity?: QualitySeverity | null;
}

export interface QualityRuleResultListResponse {
  results: QualityRuleResult[];
  total: number;
  page: number;
  page_size: number;
  latest_assessment?: {
    assessment_id: string;
    overall_score: number | null;
    assessment_status: string;
    target_type: string;
    created_at: string;
  } | null;
}

export interface ExecuteQualityCheckResponse {
  assessment_id: string;
  dataset_id: string;
  target_type: 'raw' | 'processed';
  total_rules: number;
  successful_rules: number;
  failed_execution_rules: number;
  total_records_evaluated: number;
  overall_score: number | null;
  assessment_status: 'ASSESSED' | 'NOT_ASSESSED' | 'ASSESSMENT_ERROR';
  assessment_summary?: Record<string, unknown> | null;
  created_at: string;
  results: QualityRuleResult[];
}

export interface RuleFailureInspectionResponse {
  result_id: string;
  rule_name: string;
  column_name: string;
  rule_type: string;
  severity: string;
  failed_count: number;
  total_evaluated: number;
  truncated: boolean;
  source: 'live' | 'cached';
  samples: FailureSampleItem[];
}

export interface SeverityBreakdownItem {
  severity: QualitySeverity;
  weight: number;
  total_rules: number;
  evaluated_rules: number;
  passed_rules: number;
  failing_rules: number;
  error_rules: number;
  weighted_pass_percentage?: number | null;
}

export interface ColumnQualitySummaryItem {
  column_name: string;
  rules_evaluated: number;
  passed_rules: number;
  failing_rules: number;
  min_pass_percentage: number;
  avg_pass_percentage: number;
  worst_severity?: QualitySeverity | null;
}

export interface CriticalRuleFailureItem {
  result_id: string;
  rule_id: string;
  rule_name: string;
  column_name: string;
  rule_type: QualityRuleType;
  failed_count: number;
  total_evaluated: number;
  pass_percentage: number;
  failure_percentage: number;
}

export interface QualityAssessment {
  assessment_id: string;
  dataset_id: string;
  profile_id?: string | null;
  target_type: 'raw' | 'processed';
  total_rules: number;
  successful_rules: number;
  failed_execution_rules: number;
  total_records_evaluated: number;
  overall_score: number | null;
  assessment_status: 'ASSESSED' | 'NOT_ASSESSED' | 'ASSESSMENT_ERROR';
  assessment_summary?: Record<string, unknown> | null;
  created_at: string;
}

export interface QualityScoreRuleFailureItem {
  result_id: string;
  rule_id: string;
  rule_name: string;
  column_name: string;
  rule_type: string;
  severity: QualitySeverity;
  passed_count: number;
  failed_count: number;
  total_evaluated: number;
  pass_percentage: number;
  failure_percentage: number;
}

export interface QualityScoreResponse {
  dataset_id: string;
  dataset_name: string;
  assessment_status: 'ASSESSED' | 'NOT_ASSESSED' | 'ASSESSMENT_ERROR';
  overall_score: number | null;
  latest_assessment?: QualityAssessment | null;
  severity_breakdown: SeverityBreakdownItem[];
  critical_failures: CriticalRuleFailureItem[];
  column_quality: ColumnQualitySummaryItem[];
  rule_failures: QualityScoreRuleFailureItem[];
}

export interface QualityHistoryResponse {
  dataset_id: string;
  assessments: QualityAssessment[];
  total: number;
}

export interface AssessmentComparisonResponse {
  baseline_assessment: QualityAssessment;
  comparison_assessment: QualityAssessment;
  score_delta: number | null;
  passed_rules_delta: number;
  failing_rules_delta: number;
  rule_deltas: {
    rule_id: string;
    rule_name: string;
    column_name: string;
    severity: QualitySeverity;
    baseline_pass_pct: number | null;
    comparison_pass_pct: number | null;
    pass_pct_delta: number | null;
    baseline_failed: number | null;
    comparison_failed: number | null;
  }[];
}

export interface QualityInsightItem {
  insight_id: string;
  category: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO' | 'POSITIVE';
  title: string;
  description: string;
  affected_column?: string | null;
  metric_value?: string | null;
  recommendation: string;
  suggested_action?: string | null;
}

export interface QualityInsightsResponse {
  dataset_id: string;
  dataset_name: string;
  profile_id?: string | null;
  assessment_id?: string | null;
  assessment_status: string;
  overall_score: number | null;
  generated_at: string;
  insights: QualityInsightItem[];
  recommendations: string[];
}
