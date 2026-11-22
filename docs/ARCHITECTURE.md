# Architecture & Design Specifications

## 1. System Vision & Workflow

The **Universal Data Pipeline Orchestration Platform** is a dataset-agnostic data engineering system. It does **not** assume any predefined business schema. Users can upload arbitrary CSV datasets with varying columns, delimiters, and encodings.

```mermaid
flowchart LR
    A[Generic CSV File] -->|Upload via Web UI| B[FastAPI Backend]
    B -->|Immutable Store| C[Supabase Storage: raw-datasets]
    B -->|Metadata & Schema Sniff| D[Supabase PostgreSQL]
    B -->|Queue Job: pipeline_jobs| D
    E[Dedicated Python ETL Worker] -->|FOR UPDATE SKIP LOCKED| D
    E -->|Download Raw Dataset| C
    E -->|Execute 6-Stage Transformation| F[Python ETL Engine]
    F -->|Curated Output| G[Supabase Storage: processed-datasets]
    F -->|Quarantined Records| H[Supabase Storage: rejected-datasets]
    F -->|Load Analytical Warehouse| I[Supabase Warehouse: wh_ds_*]
    I -->|DirectQuery / Import Mode| J[Power BI Desktop Dashboard]
```

---

## 2. Component Architecture

### A. Frontend Layer (React + Vite + TypeScript + Tailwind CSS)
- **Role:** Enterprise telemetry control center for dataset uploads, pipeline triggering, log inspection, and data quality visualization.
- **Key Modules:**
  - `features/dashboard`: Operational telemetry KPIs and real activity feeds.
  - `features/uploads`: Drag-and-drop CSV validation, upload progress, and immediate pipeline dispatch.
  - `features/datasets`: Catalog registry with pagination, search, status filters, and schema inspectors.
  - `features/pipeline-runs`: 6-stage execution logs, duration, status indicators, and task progression.
  - `features/data-quality`: Visual breakdown of total, valid, rejected, duplicate, and missing values.
  - `features/integrations`: Health and connectivity verification for Supabase PostgreSQL, Storage, Python ETL Worker, Docker, and Power BI.

### B. Backend API Layer (FastAPI + Pydantic v2 + SQLAlchemy 2.x)
- **Role:** Handles multipart file uploads, cloud storage mediation, schema sniffing, database metadata CRUD, job queueing, and health inspection.
- **Key Principles:**
  - Privilege isolation: Server-side service-role keys are never transmitted to client browser code.
  - Non-blocking I/O: Async route handlers with connection pooling.
  - Explicit states: Returns accurate statuses when external services are missing rather than fabricating fake results.

### C. Cloud Storage Layer (Supabase Cloud Storage)
- **Role:** Private immutable object store with three isolated buckets:
  - `raw-datasets`: Original uploaded CSV files (`<dataset_id>/original/<filename>.csv`). Never overwritten.
  - `processed-datasets`: Cleaned, validated columnar outputs (`<dataset_id>/runs/<run_id>/processed_<filename>`).
  - `rejected-datasets`: Audit records of rows that failed structural or type validation (`<dataset_id>/runs/<run_id>/rejected_<filename>`).

### D. Background Processing (Dedicated Python ETL Worker & PostgreSQL Queue)
- **Role:** Daemon service that continuously polls `pipeline_jobs` using `SELECT ... FOR UPDATE SKIP LOCKED`.
- **6-Stage Execution Pipeline:**
  1. `ingest_raw_data`: Downloads raw file from Supabase Storage (`raw-datasets`) or local staging.
  2. `detect_schema`: Sanitizes identifiers, infers column data types dynamically without schema assumptions.
  3. `profile_quality`: Validates rows, checks nulls, calculates quality percentages, and saves `DataQualityReport`.
  4. `transform_clean`: Cleans strings, strips whitespace, and standardizes null representations.
  5. `separate_datasets`: Partitions valid records to `processed-datasets` and rejected records to `rejected-datasets`.
  6. `load_supabase_warehouse`: Creates injection-safe target table (`wh_ds_*`) with proper types and batch inserts curated records.

### E. Analytical Database & Warehouse (Supabase PostgreSQL)
- **Role:** Dual responsibility for application metadata tables and dynamically generated warehouse tables:
  - **Metadata Tables:** `datasets`, `dataset_schema_versions`, `pipeline_runs`, `pipeline_jobs`, `pipeline_task_logs`, `data_quality_reports`.
  - **Warehouse Tables:** Dynamically created tables named safely (`wh_ds_<clean_uuid>`), populated in batch transactions.

### F. Business Intelligence (Microsoft Power BI Desktop)
- **Role:** Executive reporting and operational dashboards connecting directly to Supabase PostgreSQL using native PostgreSQL connector (supporting both **Import mode** and **DirectQuery mode**).
