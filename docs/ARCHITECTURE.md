# Architecture & Design Specifications

## 1. System Vision & Workflow

The **Universal Data Pipeline Orchestration Platform** is a dataset-agnostic data engineering system. It does **not** assume any predefined business schema (such as retail sales, customer records, or employee data). Users can upload arbitrary CSV datasets with varying columns, delimiters, and encodings.

```mermaid
flowchart LR
    A[Generic CSV File] -->|Upload via Web UI| B[FastAPI Backend]
    B -->|Immutable Store| C[Supabase Storage: raw-datasets]
    B -->|Metadata & Schema Sniff| D[MySQL Metadata DB]
    B -->|Trigger generic_csv_etl| E[Apache Airflow DAG]
    E -->|Execute Batch Job| F[PySpark Transformation Engine]
    F -->|Curated Output| G[Supabase Storage: processed-datasets]
    F -->|Quarantined Records| H[Supabase Storage: rejected-datasets]
    F -->|Transactional Load| I[MySQL Analytics Warehouse: wh_ds_*]
    I -->|Import Mode Refresh| J[Power BI Desktop Dashboard]
```

---

## 2. Component Architecture

### A. Frontend Layer (React + Vite + TypeScript + Tailwind CSS)
- **Role:** Enterprise telemetry control center for dataset uploads, pipeline triggering, log inspection, and data quality visualization.
- **Key Modules:**
  - `features/dashboard`: High-level operational telemetry KPIs and real activity feeds.
  - `features/uploads`: Drag-and-drop CSV validation, upload progress, and immediate pipeline dispatch.
  - `features/datasets`: Catalog registry with pagination, search, status filters, and schema inspectors.
  - `features/pipeline-runs`: Airflow execution logs, duration, status indicators, and task progression.
  - `features/data-quality`: Visual breakdown of total, valid, rejected, duplicate, and missing values.
  - `features/integrations`: Health and connectivity verification for Supabase, Airflow, MySQL, and Power BI.

### B. Backend API Layer (FastAPI + Pydantic v2 + SQLAlchemy 2.x)
- **Role:** Handles multipart file uploads, cloud storage mediation, schema sniffing, database metadata CRUD, and Airflow REST API communication.
- **Key Principles:**
  - Privilege isolation: Server-side service-role keys are never transmitted to client browser code.
  - Non-blocking I/O: Async route handlers with connection pooling.
  - Explicit states: Returns `not_configured` or `unavailable` when external services are missing rather than fabricating fake results.

### C. Cloud Storage Layer (Supabase Cloud Storage)
- **Role:** Private immutable object store with three isolated buckets:
  - `raw-datasets`: Original uploaded CSV files (`<dataset_id>/original/<filename>.csv`). Never overwritten.
  - `processed-datasets`: Cleaned, validated columnar outputs (`<dataset_id>/runs/<run_id>/processed_<filename>`).
  - `rejected-datasets`: Audit records of rows that failed structural or type validation (`<dataset_id>/runs/<run_id>/rejected_<filename>`).

### D. Workflow Orchestration Layer (Apache Airflow)
- **Role:** Directs DAG execution (`generic_csv_etl`), manages retry policies, tracks task durations, and orchestrates PySpark execution.
- **Critical Boundary:** Never passes dataset payloads through Airflow XCom. Only metadata identifiers (`dataset_id`, `run_id`, `raw_storage_path`, `target_table_name`) are shared across tasks.

### E. Data Processing Engine (PySpark)
- **Role:** Distributed batch processing engine capable of:
  - Ingestion and dialect detection
  - Dynamic schema inference without predefined column assumptions
  - Record cleansing, trimming, and null normalization
  - Structural and rule-based validation
  - Row deduplication
  - Partitioning output into curated records and rejected audit records

### F. Analytical Warehouse (MySQL 8.0)
- **Role:** Dual responsibility for application metadata tables and dynamically generated analytical tables:
  - **Metadata Tables:** `datasets`, `dataset_schema_versions`, `pipeline_runs`, `pipeline_task_logs`, `data_quality_reports`.
  - **Analytical Warehouse Tables:** Dynamically created tables named safely (`wh_ds_<hex>`), populated transactionally.

### G. Business Intelligence (Microsoft Power BI Desktop)
- **Role:** Executive reporting and operational dashboards connecting to MySQL views in **Import mode**.
