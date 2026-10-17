# Universal Data Pipeline Orchestration Platform

A generic, dataset-agnostic data engineering platform that enables users to upload arbitrary CSV datasets, store raw files in private cloud storage, orchestrate ETL workflows with Apache Airflow, transform and validate records using PySpark, load curated data into a MySQL warehouse, and visualize analytics using Microsoft Power BI.

---

## 1. Architecture Overview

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

### Dataset-Agnostic Philosophy
The platform makes **no assumptions** about business schemas (no hardcoded customer, employee, or sales tables). Uploaded files can contain arbitrary column sets. The processing engine dynamically sanitizes column headers, infers schema data types, partitions records into valid/rejected categories, and loads valid records into dataset-specific warehouse tables (`wh_ds_<hex>`).

---

## 2. Locked Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, Vitest, React Testing Library.
- **Backend:** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2.x, PyMySQL, Alembic, pytest.
- **Cloud Storage:** Supabase Cloud Storage (Private buckets: `raw-datasets`, `processed-datasets`, `rejected-datasets`).
- **Data Processing:** PySpark 3.5.
- **Workflow Orchestration:** Apache Airflow 2.8.
- **Analytics Warehouse & Metadata:** MySQL 8.0.
- **Business Intelligence:** Microsoft Power BI Desktop (Import Mode).
- **Containerization:** Docker Desktop & Docker Compose.

---

## 3. Repository Structure

```
.
├── .env.example                     # Environment template with security guidelines
├── .gitignore                       # Git ignore rules for Python, Node, Airflow, and Docker
├── docker-compose.yml               # Multi-service composition (Frontend, Backend, MySQL, Airflow)
├── README.md                        # Primary project documentation
│
├── frontend/                        # React + Vite + TypeScript application
│   ├── src/
│   │   ├── app/                     # App shell and React Router 6 setup
│   │   ├── components/              # Reusable component system (Layout, Common, Tables)
│   │   ├── features/                # Domain features (Dashboard, Datasets, Uploads, Runs, Quality)
│   │   ├── pages/                   # Route page entrypoints
│   │   ├── services/                # Typed Axios API clients
│   │   ├── types/                   # TypeScript interfaces
│   │   └── styles/                  # Tailwind CSS dark enterprise theme
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── Dockerfile
│
├── backend/                         # FastAPI application
│   ├── app/
│   │   ├── main.py                  # FastAPI application entrypoint & middleware
│   │   ├── core/                    # Pydantic settings & structured logging
│   │   ├── db/                      # SQLAlchemy 2.x models & session pooling
│   │   ├── schemas/                 # Pydantic v2 request/response models
│   │   ├── repositories/            # Database query encapsulation
│   │   ├── services/                # Supabase storage, dataset & pipeline services
│   │   └── api/routes/              # REST routes (/health, /datasets, /runs)
│   ├── alembic/                     # Database migrations
│   ├── tests/                       # Pytest test suite with in-memory SQLite fixtures
│   ├── requirements.txt
│   └── Dockerfile
│
├── airflow/                         # Workflow orchestration
│   ├── dags/
│   │   └── generic_csv_etl.py       # Core orchestration DAG
│   ├── requirements.txt
│   └── Dockerfile
│
├── spark/                           # PySpark data processing engine
│   ├── jobs/
│   │   └── generic_etl_job.py       # Batch transformation job runner
│   ├── schemas/                     # Schema inference & column sanitization
│   ├── quality/                     # Record validator & metrics aggregator
│   ├── transformations/             # Cleaner & profiler modules
│   ├── tests/                       # Pytest test suite for transformation logic
│   └── requirements.txt
│
└── docs/                            # Deep-dive architecture and design guides
    ├── ARCHITECTURE.md              # System architecture & data flow
    ├── SETUP.md                     # Installation & local run instructions
    ├── API.md                       # Complete REST API specification
    ├── STORAGE.md                   # Supabase bucket hierarchy & security rules
    ├── MYSQL.md                     # Database models & dynamic warehouse schema
    ├── AIRFLOW.md                   # Airflow DAG structure & task graph
    ├── PYSPARK.md                   # PySpark interfaces & transformation steps
    ├── POWERBI.md                   # Power BI Import mode connection guide
    ├── IMPLEMENTATION_STATUS.md     # Verifiable implementation assessment
    └── powerbi/
        └── warehouse_views.sql      # Starter SQL views for Power BI reporting
```

---

## 4. Quick Start Guide

### Step 1: Environment Setup
```bash
cp .env.example .env
```
*Note: Adjust MySQL passwords or add Supabase credentials in `.env` if available.*

### Step 2: Start with Docker Compose
```bash
docker compose up -d
```

### Step 3: Access Platform Endpoints
- **Frontend UI:** [http://localhost:5173](http://localhost:5173)
- **FastAPI Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Airflow Webserver:** [http://localhost:8080](http://localhost:8080) (`admin` / `admin_password`)
- **MySQL Port:** `localhost:3306`

---

## 5. Verification & Testing

All automated test suites in the foundation have been verified:

```bash
# 1. Backend tests (pytest - 14 tests passing)
.\.venv\Scripts\pytest backend/tests

# 2. PySpark tests (pytest - 6 tests passing)
.\.venv\Scripts\pytest spark/tests

# 3. Frontend tests (Vitest smoke test passing)
cd frontend && npm test

# 4. Frontend production bundle build (passing)
cd frontend && npm run build

# 5. Docker Compose syntax validation (passing)
docker compose config -q
```

---

## 6. Power BI Integration Plan

1. The Power BI connector uses **Import mode** (Power BI's native MySQL driver does not support native DirectQuery).
2. Four pre-built analytical views are provided in `docs/powerbi/warehouse_views.sql`:
   - `vw_powerbi_platform_kpis`
   - `vw_powerbi_dataset_catalog`
   - `vw_powerbi_pipeline_history`
   - `vw_powerbi_data_quality_summary`
3. Connect Power BI Desktop to `localhost:3306` (`pipeline_warehouse`) using Import mode and configure scheduled refreshes.

---

## 7. Next Phase: Claude Code Extension Points

This foundation provides clean integration points for the upcoming development phase:
1. **PySpark Engine:** Implement the native Spark DataFrame reader for large files and the JDBC writer to MySQL.
2. **Airflow DAG:** Connect `SparkSubmitOperator` to execute `generic_etl_job.py` within the container network.
3. **Power BI Template:** Construct a packaged `.pbit` report template bound to the warehouse views.
