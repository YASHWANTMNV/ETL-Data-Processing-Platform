# Dedicated Python ETL Worker & PostgreSQL Job Queue

## 1. Overview
The platform uses a dedicated **Python ETL Background Worker** powered by a **PostgreSQL-backed job queue** (`pipeline_jobs`). This replaces Apache Airflow, dramatically reducing resource consumption, eliminating heavyweight Docker containers, and providing immediate sub-second job dispatch.

---

## 2. Job Queue Architecture

```mermaid
flowchart TD
    A[FastAPI POST /api/datasets/{id}/runs] -->|Create PipelineRun| B[(PostgreSQL Database)]
    A -->|Insert PipelineJob: status='queued'| B
    C[Python ETL Worker Daemon] -->|SELECT FOR UPDATE SKIP LOCKED| B
    C -->|Acquire Job: status='running'| B
    C -->|Execute 6-Stage Pipeline| D[ETL Engine]
    D -->|Record Task Logs| B
    D -->|Save Quality Report| B
    D -->|Update Job: status='completed'| B
```

### Table: `pipeline_jobs`
- `id`: UUID Primary Key
- `run_id`: Foreign key to `pipeline_runs.id`
- `dataset_id`: Foreign key to `datasets.id`
- `status`: `queued` | `running` | `completed` | `failed`
- `priority`: Integer priority (default 10)
- `retry_count`: Transient failure retry tracker
- `max_retries`: Maximum retries allowed (default 3)
- `worker_id`: Identifier of the claiming worker instance
- `payload`: JSON execution payload

### Concurrency-Safe Job Claiming
Workers acquire tasks atomically using row-level locking:
```sql
SELECT * FROM pipeline_jobs
WHERE status = 'queued'
ORDER BY priority DESC, created_at ASC
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

---

## 3. The 6-Stage ETL Engine

Each claimed job executes through 6 sequential, deterministic stages with real-time task logging:

1. **`ingest_raw_data`:**
   - Downloads the raw CSV from Supabase Storage (`raw-datasets` bucket) or staging fallback.
2. **`detect_schema`:**
   - Evaluates CSV headers and sample records.
   - Cleans and deduplicates column identifiers to injection-safe SQL identifiers.
   - Infers primitive column data types (`integer`, `float`, `boolean`, `date`, `timestamp`, `string`).
3. **`profile_quality`:**
   - Runs validation rules against records.
   - Identifies structural mismatches, empty records, and duplicates.
   - Saves a persistent `DataQualityReport` with column-level missing value statistics.
4. **`transform_clean`:**
   - Strips whitespace, standardizes string casing, and standardizes null representations (`"null"`, `"N/A"`, `""` -> `None`).
5. **`separate_datasets`:**
   - Partitions data into curated valid records and rejected audit records.
   - Uploads valid records to Supabase Storage `processed-datasets`.
   - Uploads rejected records with failure reasons to `rejected-datasets`.
6. **`load_supabase_warehouse`:**
   - Dynamically constructs DDL for target table (`wh_ds_<uuid>`) with indexed `_row_id` primary key.
   - Executes batch parameterized SQL insertions.
   - Updates dataset status to `ready` with validated row and column counts.

---

## 4. Running the Worker

### Standalone Local Execution:
```bash
python backend/worker_main.py
```

### Containerized Execution (Docker Compose):
```yaml
etl-worker:
  build:
    context: ./backend
    dockerfile: Dockerfile
  container_name: pipeline_etl_worker
  restart: unless-stopped
  command: [ "python", "worker_main.py" ]
  env_file: .env
  depends_on:
    backend:
      condition: service_healthy
```

