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


---

## 6. Advanced Data Profiling (v2.0 Phase 1)

### `POST /api/datasets/{dataset_id}/profile`
Generates and persists a non-destructive dataset and column profile (`raw` or `processed`).
- **Body (optional):** `{"profile_type": "raw", "run_id": null}`
- **Response `201 Created`:** Dataset summary, datatype breakdown, candidate primary keys, composite key suggestions, and per-column statistics/histograms/top values.

### `GET /api/datasets/{dataset_id}/profiles`
Lists historical profiles for a dataset (`profile_type`, `page`, `page_size`).

### `GET /api/profiles/{profile_id}`
Retrieves full metadata and column-level profile breakdown for a specific profile ID.

### `GET /api/profiles/{profile_id}/columns`
Lists column profiles with optional `inferred_type` and `search` filters.

### `GET /api/profiles/{profile_id}/download`
Downloads the persisted profile as `json` or `csv` (`?format=json|csv`).

### `POST /api/profiles/compare`
Compares baseline and comparison profiles (`baseline_profile_id`, `comparison_profile_id`), reporting dataset deltas and column-level differences.

---

## 7. Configurable Data Quality Rules (v2.0 Phase 1)

### `POST /api/quality-rules`
Creates a dataset-scoped or global (`dataset_id: null`) declarative rule. Supported `rule_type` values: `NOT_NULL`, `UNIQUE`, `RANGE`, `REGEX`, `DATA_TYPE`, `MIN_LENGTH`, `MAX_LENGTH`, `ALLOWED_VALUES`. Severities: `CRITICAL`, `WARNING`, `INFO`.

### `GET /api/quality-rules`
Lists rules filtered by `dataset_id`, `include_global`, `severity`, `rule_type`, `enabled`, and `search`.

### `GET /api/quality-rules/{rule_id}` / `PUT /api/quality-rules/{rule_id}` / `DELETE /api/quality-rules/{rule_id}`
Reads, updates/toggles, or deletes a configured rule.

### `POST /api/datasets/{dataset_id}/quality-check`
Executes enabled applicable rules read-only against `"raw"` or `"processed"` dataset files, creating a `QualityAssessment` and `QualityRuleResult` records.

### `GET /api/datasets/{dataset_id}/quality-results` & `GET /api/quality-results/{result_id}`
Retrieves rule execution results and pass/fail summaries.

### `GET /api/quality-results/{result_id}/failures`
Inspects failing sample rows (`format=json`) or downloads failed rows (`format=csv`, or `download=true`).

---

## 8. Quality Score & Deterministic Insights (v2.0 Phase 1)

### `GET /api/datasets/{dataset_id}/quality-score`
Returns weighted score (`CRITICAL=3, WARNING=2, INFO=1`), severity breakdown, critical failures, column quality rollup, or explicit `NOT_ASSESSED` / `ASSESSMENT_ERROR` state when no evaluable rules exist.

### `GET /api/datasets/{dataset_id}/quality-history`
Lists historical `QualityAssessment` snapshots for trend charting.

### `GET /api/quality-assessments/{assessment_id}` & `GET /api/quality-assessments/compare`
Retrieves or compares two persisted quality assessments (`baseline_id`, `comparison_id`).

### `GET /api/datasets/{dataset_id}/quality-insights`
Generates deterministic insights and prioritized actionable recommendations synthesized from profiles and rule evaluations.

### `GET /api/datasets/{dataset_id}/quality-report`
Downloads the aggregated Data Quality Intelligence Report (`?format=json|csv`).
