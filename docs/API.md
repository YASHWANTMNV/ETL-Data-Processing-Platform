# REST API Reference

The platform backend provides a RESTful API built on **FastAPI**. Interactive OpenAPI documentation is accessible at `/docs` and ReDoc at `/redoc`.

Base URL: `http://localhost:8000/api`

---

## 1. System Health

### `GET /api/health`
Returns the operational health and connectivity status of the FastAPI backend, Supabase PostgreSQL database, Supabase Cloud Storage, and Python ETL background worker.

**Response `200 OK`:**
```json
{
  "status": "healthy",
  "timestamp": "2026-11-08T12:00:00.000000",
  "version": "0.1.0",
  "environment": "development",
  "services": {
    "fastapi": {
      "name": "FastAPI Backend Server",
      "status": "connected",
      "details": "Host: 0.0.0.0:8000, Mode: development",
      "latency_ms": 0.5
    },
    "supabase_postgres": {
      "name": "Supabase PostgreSQL Database",
      "status": "connected",
      "details": "Supabase Managed PostgreSQL connection active.",
      "latency_ms": 1.45
    },
    "supabase_storage": {
      "name": "Supabase Cloud Storage",
      "status": "connected",
      "details": "Supabase Storage connected: raw-datasets, processed-datasets, rejected-datasets"
    },
    "etl_worker": {
      "name": "Python ETL Worker Daemon",
      "status": "connected",
      "details": "Worker 'worker-YASHWANT-8315b78b' is active. (Jobs: 0 queued, 0 running, 2 completed)"
    }
  }
}
```

---

## 2. Dataset Management

### `GET /api/datasets`
Retrieves a paginated list of datasets registered in the warehouse.

**Query Parameters:**
- `page` (int, default: 1): Page number
- `page_size` (int, default: 20): Results per page
- `status` (string, optional): Filter by dataset status (`uploaded`, `validating`, `processing`, `ready`, `failed`)
- `search` (string, optional): Case-insensitive search on dataset name or filename

**Response `200 OK`:**
```json
{
  "items": [
    {
      "id": "e4b6c310-449e-4a6c-9481-9bdfa0a19c62",
      "name": "Q3 Sales Ingestion",
      "description": "Quarterly transactional records",
      "original_filename": "q3_sales.csv",
      "file_size_bytes": 1048576,
      "raw_storage_path": "e4b6c310-449e-4a6c-9481-9bdfa0a19c62/original/q3_sales.csv",
      "processed_storage_path": "e4b6c310-449e-4a6c-9481-9bdfa0a19c62/runs/r-5678/processed_q3_sales.csv",
      "rejected_storage_path": null,
      "status": "ready",
      "row_count": 10000,
      "column_count": 8,
      "target_table_name": "wh_ds_e4b6c310449e4a6c9481",
      "created_at": "2026-11-08T12:10:00",
      "updated_at": "2026-11-08T12:15:00"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 20
}
```

---

### `POST /api/datasets/upload`
Uploads a generic CSV file, verifies constraints, uploads to Supabase Storage, infers schema preview, and registers metadata in Supabase PostgreSQL.

**Content-Type:** `multipart/form-data`

**Form Parameters:**
- `file` (File, required): The CSV dataset file
- `name` (string, required): Friendly display name
- `description` (string, optional): Descriptive summary

**Constraints:**
- Must have `.csv` extension
- Maximum file size: Configured by `MAX_UPLOAD_SIZE_MB` (default: 100MB)
- File must not be empty (0 bytes)

**Response `201 Created`:**
Returns the newly created `DatasetResponse` object.

---

### `GET /api/datasets/{dataset_id}`
Retrieves complete metadata for a specific dataset.

**Response `200 OK`:** Returns `DatasetResponse`.
**Response `404 Not Found`:** Returned if dataset ID does not exist.

---

### `GET /api/datasets/{dataset_id}/schema`
Retrieves the inferred column schema, delimiter, encoding, and column types.

**Response `200 OK`:**
```json
{
  "dataset_id": "e4b6c310-449e-4a6c-9481-9bdfa0a19c62",
  "version_number": 1,
  "schema_definition": {
    "columns": [
      { "name": "customer_id", "data_type": "string", "nullable": true, "sample_values": [] },
      { "name": "amount", "data_type": "string", "nullable": true, "sample_values": [] }
    ],
    "total_columns": 2,
    "detected_delimiter": ",",
    "detected_encoding": "utf-8",
    "has_header": true
  },
  "detected_delimiter": ",",
  "detected_encoding": "utf-8",
  "has_header": true,
  "created_at": "2026-11-08T12:10:00"
}
```

---

### `GET /api/datasets/{dataset_id}/quality`
Retrieves the latest data quality profiling report for a dataset.

**Response `200 OK`:**
```json
{
  "id": "q-1234",
  "dataset_id": "e4b6c310-449e-4a6c-9481-9bdfa0a19c62",
  "run_id": "r-5678",
  "total_records": 10000,
  "valid_records": 9850,
  "rejected_records": 150,
  "duplicate_rows": 25,
  "missing_values_count": 48,
  "column_statistics": {
    "amount": { "null_count": 12, "null_percentage": 0.12, "approx_distinct_count": 450 }
  },
  "validation_rules_applied": {
    "structural_column_count": true,
    "empty_row_detection": true
  },
  "created_at": "2026-11-08T12:15:00"
}
```
**Response `404 Not Found`:** Returned if quality report has not been generated yet.

---

### `POST /api/datasets/{dataset_id}/runs`
Triggers an ETL pipeline execution for the given dataset by enqueuing a job in the PostgreSQL queue.

**Request Body (optional):**
```json
{
  "trigger_type": "manual"
}
```

**Response `201 Created`:**
Returns `PipelineRunResponse` showing initial status (`queued`) with all 6 stages initialized in pending status.

---

## 3. Pipeline Runs

### `GET /api/runs`
Lists all pipeline runs across datasets with pagination and status filters.

**Query Parameters:**
- `page` (int, default: 1)
- `page_size` (int, default: 20)
- `dataset_id` (string, optional)
- `status` (string, optional): Filter by `queued`, `running`, `success`, `failed`, `cancelled`

---

### `GET /api/runs/{run_id}`
Retrieves detailed telemetry for a single execution run, including 6-stage execution sequence, worker ID, job ID, and duration.

---

### `POST /api/runs/{run_id}/retry`
Retries a failed pipeline run by re-queueing its job in the PostgreSQL queue and resetting task stages to `pending`.

**Response `200 OK`:** Returns `PipelineRunResponse` with status `queued`.
