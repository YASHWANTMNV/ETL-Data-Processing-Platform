# Supabase PostgreSQL Database & Analytical Warehouse

## 1. Overview
The platform utilizes **Supabase PostgreSQL** in a unified capacity:
1. **Application Metadata Database:** Stores dataset catalog metadata, schema version history, pipeline execution telemetry, the `pipeline_jobs` queue, task logs, and data quality reports.
2. **Analytical Data Warehouse:** Hosts dataset-specific curated relational tables (`wh_ds_*`) generated dynamically by the ETL worker for downstream analytics and Power BI reporting.

---

## 2. Metadata Tables Schema

```mermaid
erDiagram
    datasets ||--o{ dataset_schema_versions : "has schema"
    datasets ||--o{ pipeline_runs : "triggers"
    datasets ||--o{ pipeline_jobs : "queued for"
    datasets ||--o{ data_quality_reports : "profiles"
    pipeline_runs ||--o{ pipeline_jobs : "executes"
    pipeline_runs ||--o{ pipeline_task_logs : "logs"
    pipeline_runs ||--o{ data_quality_reports : "generates"
```

### Table Definitions
- **`datasets`:** Master catalog of registered CSV datasets, status, file size, storage paths, and assigned warehouse table name.
- **`dataset_schema_versions`:** Versioned JSON schema representations capturing detected delimiters, column names, data types, and nullability.
- **`pipeline_runs`:** Complete history of ETL executions, tracking status (`queued`, `running`, `success`, `failed`), worker ID, job ID, and durations.
- **`pipeline_jobs`:** PostgreSQL-backed background job queue supporting atomic concurrency-safe processing (`FOR UPDATE SKIP LOCKED`).
- **`pipeline_task_logs`:** Granular logs and record counts for each of the 6 pipeline stages.
- **`data_quality_reports`:** Automated quality metrics including valid records, rejected records, duplicate rows, and column-level null distributions.

---

## 3. Dynamic Warehouse Table Generation

When an ETL run succeeds, a dedicated, injection-safe relational table is created in Supabase PostgreSQL:
- **Table Naming Convention:** `wh_ds_<clean_uuid>` (e.g. `wh_ds_a1b2c3d4e5f67890abcd`)
- **Primary Key:** `_row_id BIGSERIAL PRIMARY KEY`
- **Dynamic Typing:** Column names sanitized into clean SQL identifiers with appropriate PostgreSQL data types:
  - Integer -> `BIGINT`
  - Float -> `DOUBLE PRECISION`
  - Boolean -> `BOOLEAN`
  - Date -> `DATE`
  - Timestamp -> `TIMESTAMP`
  - String -> `TEXT`

---

## 4. Connection Configuration

```bash
# Connection Pooler URL (Transaction Mode / Session Mode)
SUPABASE_DB_URL=postgresql://postgres.txnsjmgazynpcqrqwvfm:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres
DATABASE_URL=postgresql://postgres.txnsjmgazynpcqrqwvfm:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres
```

