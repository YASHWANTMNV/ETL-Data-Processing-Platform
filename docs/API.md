# REST API Reference

The backend provides a RESTful API built on **FastAPI** with interactive OpenAPI documentation available at `/docs` and ReDoc at `/redoc`.

Base URL: `http://localhost:8000/api`

---

## 1. System Health

### `GET /api/health`
Returns the operational health of the FastAPI service, MySQL database connectivity, and local storage directories.

**Response `200 OK`:**
```json
{
  "status": "healthy",
  "service": "ETL Data Processing Platform",
  "environment": "development",
  "database": {
    "connected": true,
    "engine": "MySQL 8.0"
  },
  "storage": {
    "status": "available",
    "raw_dir": "data/raw",
    "processed_dir": "data/processed",
    "reports_dir": "data/reports",
    "quarantine_dir": "data/quarantine"
  }
}
```

---

## 2. Dataset Management

### `POST /api/datasets/upload`
Uploads a CSV or Excel (`.xlsx`) dataset. The file is validated, stored immutably in `data/raw/`, and registered in MySQL.

- **Request:** `multipart/form-data`
  - `file`: CSV or XLSX file
  - `dataset_name` (string, optional): Custom friendly name
- **Response `201 Created`:**
```json
{
  "id": "e8a946b9-38b4-4e7a-97c3-294b4b21d51f",
  "dataset_name": "Sales Q3 Report",
  "original_filename": "sales_q3.xlsx",
  "raw_file_path": "data/raw/e8a946b9_sales_q3.xlsx",
  "processed_file_path": null,
  "file_format": "xlsx",
  "row_count": 1000,
  "column_count": 12,
  "upload_timestamp": "2026-11-22T10:00:00Z",
  "processing_status": "uploaded"
}
```

### `GET /api/datasets`
Lists registered datasets with pagination and optional search/status filters.
- **Query parameters:** `page` (default: 1), `page_size` (default: 20), `status`, `search`.

### `GET /api/datasets/{dataset_id}`
Retrieves metadata for a specific dataset.

### `GET /api/datasets/{dataset_id}/download/raw`
Downloads the original untouched uploaded file from `data/raw/`.

### `GET /api/datasets/{dataset_id}/download/processed`
Downloads the cleaned, processed dataset from `data/processed/`.

---

## 3. Pipeline Registry

### `GET /api/pipelines`
Returns all registered ETL pipelines sorted by `execution_order`.

**Response `200 OK`:**
```json
{
  "items": [
    {
      "id": "pipe-missing",
      "pipeline_name": "Missing Value Handler",
      "description": "Detects missing values and performs imputation or dropping.",
      "module_name": "missing_values",
      "enabled": true,
      "execution_order": 1,
      "configuration": { "strategy": "mean" },
      "created_at": "2026-11-22T08:00:00Z"
    }
  ],
  "total": 6
}
```

### `PUT /api/pipelines/{pipeline_id}/toggle`
Enables or disables a pipeline and/or updates its runtime configuration.
- **Request Body:**
```json
{
  "enabled": true,
  "configuration": {
    "strategy": "median",
    "iqr_multiplier": 1.5
  }
}
```

---

## 4. Pipeline Execution

### `POST /api/datasets/{dataset_id}/process`
Triggers sequential execution of all enabled pipelines on the target dataset.

**Response `200 OK`:**
```json
{
  "id": "run-4f9e1a8b-...",
  "dataset_id": "e8a946b9-...",
  "dataset_name": "Sales Q3 Report",
  "status": "completed",
  "started_at": "2026-11-22T10:05:00Z",
  "completed_at": "2026-11-22T10:05:01Z",
  "execution_duration": 342.5,
  "error_message": null,
  "details": [
    {
      "pipeline_id": "pipe-missing",
      "pipeline_name": "Missing Value Handler",
      "detected_count": 14,
      "modified_count": 14,
      "removed_count": 0,
      "flagged_count": 0,
      "execution_status": "success",
      "execution_details": { "imputed_columns": { "age": "median", "salary": "mean" } }
    }
  ]
}
```

### `GET /api/runs`
Lists historical pipeline execution runs with pagination and status filters.

### `GET /api/runs/{run_id}`
Returns full execution details and per-pipeline breakdown for a specific run.

---

## 5. Reports & Audit Logging

### `GET /api/reports`
Lists high-level data quality reports.

### `GET /api/reports/{run_id}`
Retrieves quality metrics for a specific run (original vs final rows, missing values, duplicates, outliers, invalid values).

### `GET /api/reports/{run_id}/transformations`
Retrieves cell-level transformation audit logs.
- **Query parameters:** `limit` (default: 500)
- **Response items:**
```json
[
  {
    "id": "trans-1",
    "dataset_id": "e8a946b9-...",
    "run_id": "run-4f9e1a8b-...",
    "pipeline_id": "pipe-missing",
    "column_name": "age",
    "row_identifier": "3",
    "original_value": null,
    "corrected_value": "34.0",
    "transformation_reason": "Median numerical imputation",
    "created_at": "2026-11-22T10:05:00Z"
  }
]
```

### `GET /api/reports/{run_id}/download`
Downloads the machine-readable JSON quality report.

### `GET /api/reports/{run_id}/download/csv`
Downloads the complete transformation audit log as a CSV file.
