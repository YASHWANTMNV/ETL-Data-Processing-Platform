# MySQL 8.0 Database Specifications

## 1. Overview
The platform database layer is powered by **MySQL 8.0** with **InnoDB** storage engine and `utf8mb4_unicode_ci` collation. It manages:
- Dataset registrations and safe file paths
- Centralized pipeline registry
- Sequential pipeline execution runs
- Granular per-pipeline metrics
- Data quality report summaries
- Cell-level transformation audit logs
- Quarantined records

Actual datasets are stored in separated local directories (`data/raw/`, `data/processed/`, `data/quarantine/`, `data/reports/`), while MySQL stores metadata and audit trails.

---

## 2. Table Definitions

### 1. `datasets`
```sql
CREATE TABLE IF NOT EXISTS datasets (
    id VARCHAR(36) PRIMARY KEY,
    dataset_name VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    raw_file_path VARCHAR(500) NOT NULL,
    processed_file_path VARCHAR(500) NULL,
    file_format VARCHAR(10) NOT NULL,
    row_count INT NULL,
    column_count INT NULL,
    upload_timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processing_status VARCHAR(50) NOT NULL DEFAULT 'uploaded',
    INDEX idx_datasets_status (processing_status),
    INDEX idx_datasets_upload_time (upload_timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 2. `pipeline_registry`
```sql
CREATE TABLE IF NOT EXISTS pipeline_registry (
    id VARCHAR(50) PRIMARY KEY,
    pipeline_name VARCHAR(100) NOT NULL,
    description TEXT NULL,
    module_name VARCHAR(100) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    execution_order INT NOT NULL,
    configuration JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX uq_pipeline_order (execution_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 3. `pipeline_runs`
```sql
CREATE TABLE IF NOT EXISTS pipeline_runs (
    id VARCHAR(36) PRIMARY KEY,
    dataset_id VARCHAR(36) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'running',
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    execution_duration FLOAT NULL,
    error_message TEXT NULL,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
    INDEX idx_runs_dataset (dataset_id),
    INDEX idx_runs_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4. `pipeline_run_details`
```sql
CREATE TABLE IF NOT EXISTS pipeline_run_details (
    id VARCHAR(36) PRIMARY KEY,
    run_id VARCHAR(36) NOT NULL,
    pipeline_id VARCHAR(50) NOT NULL,
    detected_count INT NOT NULL DEFAULT 0,
    modified_count INT NOT NULL DEFAULT 0,
    removed_count INT NOT NULL DEFAULT 0,
    flagged_count INT NOT NULL DEFAULT 0,
    execution_status VARCHAR(50) NOT NULL DEFAULT 'success',
    execution_details JSON NULL,
    FOREIGN KEY (run_id) REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    FOREIGN KEY (pipeline_id) REFERENCES pipeline_registry(id) ON DELETE CASCADE,
    INDEX idx_run_details_run (run_id),
    INDEX idx_run_details_pipe (pipeline_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 5. `data_quality_reports`
```sql
CREATE TABLE IF NOT EXISTS data_quality_reports (
    id VARCHAR(36) PRIMARY KEY,
    dataset_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36) NOT NULL,
    original_rows INT NOT NULL DEFAULT 0,
    final_rows INT NOT NULL DEFAULT 0,
    original_columns INT NOT NULL DEFAULT 0,
    final_columns INT NOT NULL DEFAULT 0,
    missing_values_detected INT NOT NULL DEFAULT 0,
    duplicates_detected INT NOT NULL DEFAULT 0,
    invalid_values_detected INT NOT NULL DEFAULT 0,
    outliers_detected INT NOT NULL DEFAULT 0,
    quality_summary JSON NULL,
    report_path VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
    FOREIGN KEY (run_id) REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    INDEX idx_reports_dataset (dataset_id),
    INDEX idx_reports_run (run_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 6. `transformation_logs`
```sql
CREATE TABLE IF NOT EXISTS transformation_logs (
    id VARCHAR(36) PRIMARY KEY,
    dataset_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36) NOT NULL,
    pipeline_id VARCHAR(50) NOT NULL,
    column_name VARCHAR(255) NOT NULL,
    row_identifier VARCHAR(100) NOT NULL,
    original_value TEXT NULL,
    corrected_value TEXT NULL,
    transformation_reason VARCHAR(500) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
    FOREIGN KEY (run_id) REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    FOREIGN KEY (pipeline_id) REFERENCES pipeline_registry(id) ON DELETE CASCADE,
    INDEX idx_trans_logs_dataset (dataset_id),
    INDEX idx_trans_logs_run (run_id),
    INDEX idx_trans_logs_col (column_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 7. `quarantined_records`
```sql
CREATE TABLE IF NOT EXISTS quarantined_records (
    id VARCHAR(36) PRIMARY KEY,
    dataset_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36) NOT NULL,
    original_record JSON NOT NULL,
    quarantine_reason VARCHAR(500) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
    FOREIGN KEY (run_id) REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    INDEX idx_quarantine_dataset (dataset_id),
    INDEX idx_quarantine_run (run_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 3. Database Initialization
Import `database/schema.sql` directly:
```bash
mysql -u root -p etl_platform < database/schema.sql
```
This automatically sets up all 7 tables and seeds the 6 foundational pipelines.


---

## 4. ETL Platform 2.0 Phase 1 Additive Tables

Applied safely via `database/migrations/002_etl_platform_2_phase1.sql` (and synced in `database/schema.sql`) using `CREATE TABLE IF NOT EXISTS` so all existing tables and rows remain untouched:

### 8. `dataset_profiles`
Stores dataset-level profiling snapshots (`profile_id`, `dataset_id`, `run_id`, `profile_type`, `source_file_size`, `total_rows`, `total_columns`, `total_nulls`, `missing_percentage`, `duplicate_rows`, `empty_columns_count`, `constant_columns_count`, `sampled`, `sampling_methodology`, `profile_summary` JSON, `created_at`).

### 9. `column_profiles`
Stores per-column profiling statistics (`id`, `profile_id`, `column_name`, `inferred_type`, `null_count`, `null_percentage`, `unique_count`, `unique_percentage`, `empty_string_count`, `min_value`, `max_value`, `mean_value`, `median_value`, `std_deviation`, `q1_value`, `q3_value`, `is_constant`, `additional_stats` JSON) with unique constraint `uq_profile_column (profile_id, column_name)`.

### 10. `quality_rules`
Stores reusable global (`dataset_id = NULL`) and dataset-scoped validation rules (`rule_id`, `dataset_id`, `rule_name`, `column_name`, `rule_type`, `rule_config` JSON, `severity`, `enabled`, `created_at`, `updated_at`).

### 11. `quality_assessments`
Stores weighted quality assessment summaries (`assessment_id`, `dataset_id`, `profile_id`, `target_type`, `total_rules`, `successful_rules`, `failed_execution_rules`, `total_records_evaluated`, `overall_score`, `assessment_status`, `assessment_summary` JSON, `created_at`).

### 12. `quality_rule_results`
Stores per-rule execution outcomes (`result_id`, `rule_id`, `dataset_id`, `profile_id`, `run_id`, `assessment_id`, `target_type`, `total_evaluated`, `passed_count`, `failed_count`, `pass_percentage`, `failure_percentage`, `execution_status`, `execution_message`, `failed_samples` JSON, `execution_duration`, `executed_at`).
