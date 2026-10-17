# Apache Airflow Orchestration Foundation

## 1. Overview
**Apache Airflow** directs the workflow orchestration tier of the platform. It executes batch ingestion tasks, tracks dependency graphs, handles automatic task retries, and coordinates PySpark transformation jobs.

---

## 2. DAG Specification: `generic_csv_etl`

File location: `airflow/dags/generic_csv_etl.py`

### DAG Configuration
- **DAG Identifier:** `generic_csv_etl`
- **Schedule:** `None` (On-demand execution triggered via FastAPI `/api/datasets/{dataset_id}/runs`)
- **Default Retries:** 1 with exponential backoff

### Task Graph
```mermaid
graph LR
    A[validate_raw_csv_metadata] --> B[execute_pyspark_transformation]
    B --> C[load_curated_mysql_warehouse]
```

### Task Descriptions
1. **`validate_raw_csv_metadata`:**
   - Extracts `dataset_id`, `run_id`, `raw_storage_path`, and `target_table_name` from DAG configuration.
   - Validates existence and accessibility of the raw object in Supabase Storage.
2. **`execute_pyspark_transformation`:**
   - Submits the generic PySpark job (`spark/jobs/generic_etl_job.py`).
   - Profiles data, applies cleaning rules, isolates rejected records into quarantine, and outputs curated data.
3. **`load_curated_mysql_warehouse`:**
   - Inserts curated records into the dataset's safe MySQL table (`wh_ds_*`).
   - Emits task-level completion telemetry back to the metadata database.

---

## 3. Critical Architectural Rules

> [!CAUTION]
> **Never pass dataset payloads through Airflow XCom.**
> 
> XCom is intended exclusively for lightweight task state and orchestration metadata (such as dataset UUIDs, run UUIDs, and storage object paths). Entire datasets must be transferred directly through cloud storage or stream pipes.

---

## 4. Extension Points for Claude Code

In Phase 2, Claude Code will extend this foundation with:
1. Production `SparkSubmitOperator` binding within the Docker network.
2. Automated DAG failure alerting hooks (email or Slack callbacks).
3. Airflow REST API authentication hardening.
