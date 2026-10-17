-- =============================================================================
-- POWER BI ANALYTICAL WAREHOUSE VIEWS (MySQL 8.0)
-- Universal Data Pipeline Orchestration Platform
-- =============================================================================
-- These SQL views provide consolidated telemetry for Power BI Desktop in Import Mode.
-- The Power BI native MySQL connector operates via Import Mode (not native DirectQuery).
-- Data refreshes are scheduled periodically (e.g., hourly, daily) in the Power BI Service.
-- =============================================================================

USE pipeline_warehouse;

-- 1. View: Platform KPI Summary
CREATE OR REPLACE VIEW vw_powerbi_platform_kpis AS
SELECT
    COUNT(DISTINCT d.id) AS total_datasets,
    COUNT(DISTINCT pr.id) AS total_pipeline_runs,
    SUM(CASE WHEN pr.status = 'success' THEN 1 ELSE 0 END) AS successful_runs,
    SUM(CASE WHEN pr.status = 'failed' THEN 1 ELSE 0 END) AS failed_runs,
    SUM(CASE WHEN pr.status IN ('running', 'queued') THEN 1 ELSE 0 END) AS in_flight_runs,
    COALESCE(SUM(d.row_count), 0) AS total_curated_rows,
    COALESCE(AVG(pr.duration_seconds), 0) AS avg_duration_seconds
FROM datasets d
LEFT JOIN pipeline_runs pr ON d.id = pr.dataset_id;


-- 2. View: Dataset Catalog & Storage Telemetry
CREATE OR REPLACE VIEW vw_powerbi_dataset_catalog AS
SELECT
    d.id AS dataset_id,
    d.name AS dataset_name,
    d.original_filename,
    d.file_size_bytes,
    ROUND(d.file_size_bytes / (1024 * 1024), 2) AS file_size_mb,
    d.status AS dataset_status,
    d.row_count,
    d.column_count,
    d.target_table_name,
    d.created_at AS uploaded_at,
    d.updated_at AS last_updated_at,
    dsv.detected_delimiter,
    dsv.detected_encoding
FROM datasets d
LEFT JOIN dataset_schema_versions dsv 
    ON d.id = dsv.dataset_id 
    AND dsv.version_number = (
        SELECT MAX(v2.version_number) 
        FROM dataset_schema_versions v2 
        WHERE v2.dataset_id = d.id
    );


-- 3. View: Pipeline Execution Runs & Task Durations
CREATE OR REPLACE VIEW vw_powerbi_pipeline_history AS
SELECT
    pr.id AS run_id,
    pr.dataset_id,
    d.name AS dataset_name,
    pr.airflow_dag_run_id,
    pr.status AS run_status,
    pr.trigger_type,
    pr.started_at,
    pr.completed_at,
    pr.duration_seconds,
    pr.error_message,
    pr.created_at AS run_created_at
FROM pipeline_runs pr
JOIN datasets d ON pr.dataset_id = d.id;


-- 4. View: Data Quality & Profiling Metrics
CREATE OR REPLACE VIEW vw_powerbi_data_quality_summary AS
SELECT
    dqr.id AS quality_report_id,
    dqr.dataset_id,
    d.name AS dataset_name,
    dqr.run_id,
    dqr.total_records,
    dqr.valid_records,
    dqr.rejected_records,
    dqr.duplicate_rows,
    dqr.missing_values_count,
    CASE 
        WHEN dqr.total_records > 0 
        THEN ROUND((dqr.valid_records / dqr.total_records) * 100, 2) 
        ELSE 0 
    END AS quality_pass_percentage,
    dqr.created_at AS profiled_at
FROM data_quality_reports dqr
JOIN datasets d ON dqr.dataset_id = d.id;
