# ETL Platform 2.0 – Advanced Data Intelligence

A simple, reliable, local data processing and quality intelligence platform built with **React 18**, **FastAPI**, **Pandas**, and **MySQL 8.0**. Extending the foundational v1.0 pipeline platform without breaking existing behavior, ETL Platform 2.0 adds **Advanced Data Profiling**, a **Configurable Data Quality Rules Engine**, **Weighted Quality Scoring (`CRITICAL=3, WARNING=2, INFO=1`)**, and **Deterministic Insights & Recommendations**, while preserving all raw files, processed outputs, audit logs, and **Microsoft Power BI** connectivity.

---

## 1. Architecture & Workflow

```mermaid
flowchart TD
    A["Raw Dataset (CSV / XLSX)"] -->|Multipart Upload| B["FastAPI Backend (/api/datasets/upload)"]
    B -->|Save Original (Untouched)| C["Local Storage: data/raw/"]
    B -->|Register Metadata| D[("MySQL 8.0: datasets")]
    
    B -->|Trigger Processing| E["ETL Engine (Sequential Execution)"]
    
    subgraph Pipelines ["6 Registered Foundational Pipelines"]
        P1["1. Missing Value Handler (Impute/Drop)"]
        P2["2. Duplicate Detector (Exact & Key-based)"]
        P3["3. Data Type Validator (Numeric/Date Coercion)"]
        P4["4. Outlier Detector (IQR &plusmn; 1.5)"]
        P5["5. Data Standardization (Whitespace & Casing)"]
        P6["6. Data Validation (Nulls, Formats, Constraints)"]
        P1 --> P2 --> P3 --> P4 --> P5 --> P6
    end
    
    E --> Pipelines
    
    Pipelines -->|Audit Logging| F[("MySQL: transformation_logs")]
    Pipelines -->|Pipeline Metrics| G[("MySQL: pipeline_run_details")]
    Pipelines -->|Quarantined Rows| H["Local Storage: data/quarantine/"]
    
    Pipelines -->|Curated Dataset| I["Local Storage: data/processed/"]
    Pipelines -->|JSON & CSV Reports| J["Local Storage: data/reports/"]
    Pipelines -->|Quality Summary| K[("MySQL: data_quality_reports")]
    
    I -->|Direct Load / Folder| L["Microsoft Power BI Desktop"]
    D & G & K & F -->|MySQL Connector| L
```

---

## 2. Technology Stack

| Layer | Technology | Description |
|---|---|---|
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS | Telemetry dashboard, dataset management, pipeline toggling, execution viewer, audit reporting |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2 | RESTful API endpoints, CORS middleware, multipart uploads, error handlers |
| **Data Processing** | Pandas 2.x, NumPy, OpenPyXL | In-memory extraction, profiling, type casting, IQR calculations, and export |
| **Database** | MySQL 8.0, SQLAlchemy 2.0, PyMySQL | Relational metadata catalog, pipeline registry, run history, audit logs |
| **Storage** | Local File System (Strictly Separated) | `data/raw/`, `data/processed/`, `data/reports/`, `data/quarantine/` |
| **Reporting** | JSON & CSV | Dataset-level quality reports, downloadable transformation audit logs |
| **Analytics & BI** | Microsoft Power BI Desktop | Direct MySQL database connection & Processed CSV ingestion |

---

## 3. Project Directory Structure

```
ETL-Project/
│
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app entrypoint, CORS, exception handlers
│   │   ├── config.py                # Pydantic v2 application settings & folder resolvers
│   │   ├── database.py              # SQLAlchemy engine, session maker, DB initialization
│   │   │
│   │   ├── models/                  # SQLAlchemy 2.0 ORM models (12 MySQL tables)
│   │   │   ├── dataset.py           # datasets
│   │   │   ├── pipeline.py          # pipeline_registry
│   │   │   ├── run.py               # pipeline_runs, pipeline_run_details
│   │   │   ├── report.py            # data_quality_reports
│   │   │   ├── log.py               # transformation_logs
│   │   │   ├── quarantine.py        # quarantined_records
│   │   │   ├── profiling.py         # dataset_profiles, column_profiles (v2.0)
│   │   │   ├── quality_rule.py      # quality_rules (v2.0)
│   │   │   └── quality_rule_result.py # quality_assessments, quality_rule_results (v2.0)
│   │   │
│   │   ├── schemas/                 # Pydantic v2 request/response schemas
│   │   │   ├── dataset.py
│   │   │   ├── pipeline.py
│   │   │   ├── run.py
│   │   │   ├── report.py
│   │   │   ├── profiling.py         # v2.0 profiling schemas
│   │   │   ├── quality_rules.py     # v2.0 rules schemas
│   │   │   └── quality_score.py     # v2.0 scoring & insights schemas
│   │   │
│   │   ├── routes/                  # Modular REST API endpoints
│   │   │   ├── datasets.py          # /api/datasets (upload, list, get, download raw/processed)
│   │   │   ├── pipelines.py         # /api/pipelines (registry, toggle, config)
│   │   │   ├── execution.py         # /api/datasets/{id}/process, /api/runs
│   │   │   ├── reports.py           # /api/reports (quality summary, audit logs, download)
│   │   │   ├── profiling.py         # /api/datasets/{id}/profile, /api/profiles/* (v2.0)
│   │   │   ├── quality_rules.py     # /api/quality-rules/*, /quality-check, /quality-results (v2.0)
│   │   │   └── quality_insights.py  # /quality-score, /quality-history, /quality-insights (v2.0)
│   │   │
│   │   ├── pipelines/               # 6 Foundational ETL Pipelines
│   │   │   ├── base.py              # BasePipeline abstract class & result dataclasses
│   │   │   ├── missing_values.py    # Mean/median/mode/constant imputation & drop
│   │   │   ├── duplicates.py        # Exact and key-based detection & quarantine
│   │   │   ├── data_types.py        # Numeric & ISO-date coercion with conversion logging
│   │   │   ├── outliers.py          # Non-destructive IQR outlier detection (&plusmn;1.5)
│   │   │   ├── standardization.py   # Whitespace stripping & casing standardization
│   │   │   └── validation.py        # Required columns, null constraints, regex validation
│   │   │
│   │   ├── services/                # Business logic services
│   │   │   ├── dataset_service.py   # Upload validation, profiling, safe storage
│   │   │   ├── pipeline_registry.py # Dynamic pipeline discovery & state management
│   │   │   ├── etl_engine.py        # Sequential pipeline execution engine
│   │   │   ├── report_generator.py  # JSON reports & CSV audit log generator
│   │   │   ├── profiling_engine.py  # v2.0 advanced dataset & column profiling engine
│   │   │   ├── quality_rules_engine.py # v2.0 safe allowlisted quality rules evaluator
│   │   │   ├── quality_scoring_service.py # v2.0 weighted quality score engine
│   │   │   └── quality_insights_service.py # v2.0 deterministic insights & report export
│   │   │
│   │   └── utils/
│   │       └── file_utils.py        # Safe paths, format detection, chunked readers
│   │
│   ├── tests/                       # Complete Pytest test suite (29 tests)
│   │   ├── test_health.py
│   │   ├── test_api_datasets.py
│   │   ├── test_api_pipelines.py
│   │   ├── test_api_execution.py
│   │   ├── test_api_reports.py
│   │   ├── test_pipelines.py
│   │   ├── test_e2e_live_datasets.py
│   │   ├── test_profiling.py
│   │   ├── test_quality_rules.py
│   │   ├── test_quality_scoring_insights.py
│   │   └── test_mysql_integration.py
│   │
│   └── requirements.txt
│
├── frontend/                        # React 18 + Vite + TypeScript application
│   ├── src/
│   │   ├── app/routes.tsx           # React Router 6 configuration
│   │   ├── components/layout/       # Sidebar, Navbar, AppLayout
│   │   ├── components/common/       # Button, Card, Badge, Modal, Toast
│   │   ├── components/tables/       # Generic typed DataTable
│   │   ├── pages/                   # 9 Application Pages (6 Foundational + 3 v2.0)
│   │   │   ├── DashboardPage.tsx    # Operational KPIs, recent datasets, recent runs
│   │   │   ├── UploadPage.tsx       # Dedicated CSV/XLSX drag-and-drop upload page
│   │   │   ├── DatasetsPage.tsx     # Catalog search, filters, inspection, downloads
│   │   │   ├── PipelinesPage.tsx    # Pipeline toggles, order badges, JSON config editor
│   │   │   ├── ProcessingPage.tsx   # ETL execution trigger, sequential breakdown, timings
│   │   │   ├── ReportsPage.tsx      # Quality KPIs, audit log table, Power BI guide
│   │   │   ├── DataProfilingPage.tsx # v2.0 Profiling KPIs, histograms, keys, comparison
│   │   │   ├── QualityRulesPage.tsx  # v2.0 8-rule configurator, checks & failure inspector
│   │   │   └── QualityDashboardPage.tsx # v2.0 Score gauge, trend chart & deterministic insights
│   │   ├── services/                # Axios typed API services
│   │   └── types/                   # TypeScript interfaces matching backend models
│   ├── package.json
│   └── vite.config.ts
│
├── data/                            # Strictly Separated Storage Folders
│   ├── raw/                         # Original uploaded files (never modified)
│   ├── processed/                   # Successfully cleaned & validated outputs
│   ├── reports/                     # Machine-readable JSON reports & CSV audit logs
│   ├── quarantine/                  # Flagged or rejected records
│   ├── sample_test_dirty.csv        # Realistic CSV test file with dirty data
│   └── sample_test_sales.xlsx       # Realistic XLSX test file with dirty data
│
├── database/
│   └── schema.sql                   # MySQL 8.0 DDL & initial seed data
│
├── .env.example                     # Environment configuration template
├── .gitignore
└── README.md
```

---

## 4. MySQL Database Schema

The platform uses MySQL 8.0 with InnoDB tables, UTF8MB4 encoding, foreign keys, and indexes:

1. **`datasets`**: Tracks dataset identity, original filename, safe raw file path, processed file path, file format (`csv` / `xlsx`), row count, column count, and `processing_status` (`uploaded`, `processing`, `completed`, `failed`).
2. **`pipeline_registry`**: Central catalog of available pipelines with unique ID, name, module, execution order, enabled toggle, and JSON runtime configuration.
3. **`pipeline_runs`**: Records individual ETL executions per dataset, run status (`running`, `completed`, `failed`), start time, completion time, duration (ms), and error message.
4. **`pipeline_run_details`**: Execution breakdown per pipeline stage: detected count, modified count, removed count, flagged count, execution status (`success`, `failed`, `skipped`), and detailed JSON execution summary.
5. **`data_quality_reports`**: High-level dataset quality summary comparing original vs. final rows, original vs. final columns, missing values count, duplicates count, invalid values count, outliers count, and path to JSON report.
6. **`transformation_logs`**: Cell-level audit trail: captures `column_name`, `row_identifier`, `original_value`, `corrected_value`, `transformation_reason`, and timestamp.
7. **`quarantined_records`**: Quarantined raw record payloads (JSON) and reason for removal.
8. **`dataset_profiles` & `column_profiles`** *(v2.0)*: Dataset-level profiling snapshots, type breakdowns, candidate keys, column quartiles/histograms, and top frequent values.
9. **`quality_rules`, `quality_assessments`, & `quality_rule_results`** *(v2.0)*: Reusable global and dataset-scoped validation rules, weighted assessment scores (`ASSESSED` / `NOT_ASSESSED` / `ASSESSMENT_ERROR`), and per-rule pass/fail samples.

---

## 5. The 6 Registered Foundational Pipelines

The platform discovers enabled pipelines in the database and executes them sequentially:

| Order | Pipeline | Module | Capabilities |
|---|---|---|---|
| **#1** | **Missing Value Handler** | `missing_values` | Detects nulls column-wise; performs mean, median, mode, or constant imputation; optionally drops rows exceeding missing thresholds. |
| **#2** | **Duplicate Detector** | `duplicates` | Detects exact duplicates and configurable primary-key duplicates; quarantines duplicate records non-silently. |
| **#3** | **Data Type Validator** | `data_types` | Coerces numeric strings to numbers and date strings to ISO `YYYY-MM-DD`; records conversion attempts and logs failed coercions. |
| **#4** | **Outlier Detector** | `outliers` | Applies Tukey's Interquartile Range method ($Q_1 - 1.5 \times IQR$ to $Q_3 + 1.5 \times IQR$); flags unusual values without destructively deleting rows. |
| **#5** | **Data Standardization** | `standardization` | Strips leading/trailing whitespace, standardizes casing (lowercase/uppercase/titlecase), and maps categorical codes (e.g. `m` &rarr; `Male`, `f` &rarr; `Female`). |
| **#6** | **Data Validation** | `validation` | Enforces mandatory column presence, not-null constraints, numerical range constraints (min/max), and email format regex; quarantines failing records. |

---

## 6. Transformation-Level Audit Logging

Every cell modification produces a discrete log in MySQL and is exported to a downloadable CSV audit report:

```
Row: 2  | Column: email  | Original: bob.jones@invalid-email | Corrected: NULL | Reason: Invalid email format quarantined
Row: 3  | Column: age    | Original: NULL                    | Corrected: 33.5 | Reason: Median numerical imputation
Row: 7  | Column: gender | Original: M                       | Corrected: Male | Reason: Categorical standardization mapping
Row: 1  | Column: full_name | Original: "  Alice Smith  "   | Corrected: "Alice Smith" | Reason: Whitespace trimmed
```

---

## 7. Local Setup & Execution Guide

### Prerequisites
- **Python 3.11+**
- **Node.js 18+ & npm**
- **MySQL Server 8.0+**

### Step 1: Clone and Set Up the Database
```bash
# 1. Start MySQL Server (e.g. Windows Service or mysqld)
# 2. Create the database and import schema.sql:
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS etl_platform;"
mysql -u root -p etl_platform < database/schema.sql
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Ensure your MySQL credentials match in `.env`:
```env
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DATABASE=etl_platform
```

### Step 3: Start the Backend (FastAPI)
```bash
# Navigate to backend and activate virtualenv
cd backend
# Windows:
..\.venv\Scripts\activate
# Install dependencies:
pip install -r requirements.txt

# Start FastAPI server with live reload:
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- **Backend API:** `http://127.0.0.1:8000`
- **Swagger Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/api/health`

### Step 4: Start the Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
- **Web UI:** `http://localhost:5173`

---

## 8. Microsoft Power BI Integration Guide

Power BI Desktop connects to the platform using two complementary methods:

### Method A: Direct MySQL Database Connection (Telemetry & Quality Reports)
1. Open **Power BI Desktop**.
2. Click **Get Data** &rarr; Select **MySQL database** &rarr; Click **Connect**.
3. Connection Parameters:
   - **Server:** `127.0.0.1:3306`
   - **Database:** `etl_platform`
   - **Data Connectivity Mode:** `Import` (recommended for reporting) or `DirectQuery` (real-time).
4. Enter MySQL credentials (`root` and password).
5. Select the reporting tables:
   - `datasets`: Ingestion history, file dimensions, and processing status.
   - `pipeline_runs`: Execution run durations and error history.
   - `data_quality_reports`: Row retention, missing value counts, and outlier summaries.
   - `transformation_logs`: Granular cell-level audit trail.
6. Click **Load**.

### Method B: Processed CSV Folder Ingestion (Cleaned Datasets)
1. In Power BI Desktop, click **Get Data** &rarr; **Folder** (or **Text/CSV**).
2. Browse to the local processed directory:
   ```
   D:\ETL Pipeline\data\processed
   ```
3. Click **Combine & Transform Data** to automatically ingest all cleaned datasets for business reporting and DAX analytics.

---

## 9. Verification & Automated Test Suite

The platform includes 29 backend pytest tests (unit, API, E2E live datasets, and MySQL 8.0 integration), 10 frontend Vitest component tests, and TypeScript/Vite production build verification:

```bash
# 1. Run backend unit, API, and E2E tests:
.\.venv\Scripts\pytest backend/tests --ignore=backend/tests/test_mysql_integration.py -v

# 2. Run non-destructive MySQL 8.0 integration test (requires running local MySQL):
.\.venv\Scripts\pytest backend/tests/test_mysql_integration.py -v

# 3. Run frontend Vitest tests & production build:
npm --prefix frontend test
npm --prefix frontend run build
```

### Test Results Summary
- Offline backend suite (`backend/tests --ignore=backend/tests/test_mysql_integration.py`): **28/28 PASSED**
  - Existing baseline suite: **19/19 PASSED** (`test_api_datasets.py`, `test_api_execution.py`, `test_api_pipelines.py`, `test_api_reports.py`, `test_e2e_live_datasets.py`, `test_health.py`, `test_pipelines.py`)
  - `test_profiling.py`: **4/4 PASSED**
  - `test_quality_rules.py`: **3/3 PASSED**
  - `test_quality_scoring_insights.py`: **2/2 PASSED**
- Live MySQL 8.0 integration (`test_mysql_integration.py`): **1/1 PASSED**
- Frontend Vitest (`V2IntelligencePages.test.tsx` + `App.test.tsx`): **10/10 PASSED**
- Frontend build (`tsc && vite build`): **PASSED (0 TypeScript errors, 1572 modules transformed)**
