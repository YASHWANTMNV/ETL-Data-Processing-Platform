# Universal Data Pipeline Orchestration Platform

A generic, dataset-agnostic data engineering platform that enables users to upload arbitrary CSV datasets, store raw files in Supabase Cloud Storage, orchestrate ETL workflows with a dedicated Python ETL Worker and PostgreSQL job queue, transform and validate records, load curated data into Supabase PostgreSQL, and visualize analytics using Microsoft Power BI.

---

## 1. Architecture Overview

```mermaid
flowchart LR
    A[Generic CSV File] -->|Upload via Web UI| B[FastAPI Backend]
    B -->|Immutable Store| C[Supabase Storage: raw-datasets]
    B -->|Metadata & Schema Sniff| D[Supabase PostgreSQL]
    B -->|Queue Job: pipeline_jobs| D
    E[Dedicated Python ETL Worker] -->|FOR UPDATE SKIP LOCKED| D
    E -->|Download Raw Dataset| C
    E -->|Execute 6-Stage Transformation| F[ETL Processing Engine]
    F -->|Curated Output| G[Supabase Storage: processed-datasets]
    F -->|Quarantined Records| H[Supabase Storage: rejected-datasets]
    F -->|Batch Load Warehouse| I[Supabase Warehouse: wh_ds_*]
    I -->|DirectQuery / Import Mode| J[Power BI Desktop Dashboard]
```

### Dataset-Agnostic Philosophy
The platform makes **no assumptions** about business schemas. Uploaded files can contain arbitrary column sets. The processing engine dynamically sanitizes column headers, infers schema data types, partitions records into valid/rejected categories, isolates quarantine records in object storage, and loads valid records into dataset-specific warehouse tables (`wh_ds_<hex>`).

---

## 2. Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, Vitest.
- **Backend:** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2.x, psycopg2, Alembic, pytest.
- **Database & Warehouse:** Supabase PostgreSQL (Managed cloud PostgreSQL).
- **Cloud Storage:** Supabase Cloud Storage (Private buckets: `raw-datasets`, `processed-datasets`, `rejected-datasets`).
- **ETL Processing:** Python, Pandas, PySpark, pure-Python fallback transformation engine.
- **Background Worker:** Dedicated Python ETL Worker (`backend/worker_main.py`) with PostgreSQL atomic queue (`FOR UPDATE SKIP LOCKED`).
- **Business Intelligence:** Microsoft Power BI Desktop (PostgreSQL Connector — DirectQuery & Import Modes).
- **Containerization:** Docker Desktop & Docker Compose (`backend`, `etl-worker`, `frontend`).

---

## 3. Repository Structure

```
.
├── .env.example                     # Environment template with security guidelines
├── .gitignore                       # Git ignore rules for Python, Node, and Docker
├── docker-compose.yml               # Multi-service composition (Backend, ETL Worker, Frontend)
├── README.md                        # Primary project documentation
│
├── frontend/                        # React + Vite + TypeScript application
│   ├── src/
│   │   ├── app/                     # App shell and React Router 6 setup
│   │   ├── components/              # Reusable component system (Layout, Common, Tables)
│   │   ├── features/                # Domain features (Dashboard, Datasets, Uploads, Runs, Quality, Integrations)
│   │   ├── pages/                   # Route page entrypoints
│   │   ├── services/                # Typed Axios API clients
│   │   ├── types/                   # TypeScript interfaces
│   │   └── styles/                  # Tailwind CSS dark enterprise theme
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── Dockerfile
│
├── backend/                         # FastAPI application & ETL Worker
│   ├── app/
│   │   ├── main.py                  # FastAPI application entrypoint & middleware
│   │   ├── core/                    # Pydantic settings & structured logging
│   │   ├── db/                      # SQLAlchemy models & PostgreSQL connection pooling
│   │   ├── schemas/                 # Pydantic v2 request/response models
│   │   ├── repositories/            # Database query & queue encapsulation
│   │   ├── services/                # Supabase storage, dataset & pipeline services
│   │   ├── worker/                  # Dedicated Python ETL background worker daemon
│   │   └── api/routes/              # REST routes (/health, /datasets, /runs)
│   ├── worker_main.py               # Worker daemon CLI entrypoint
│   ├── alembic/                     # Database migrations
│   ├── tests/                       # Pytest test suite with in-memory SQLite fixtures
│   ├── requirements.txt
│   └── Dockerfile
│
├── spark/                           # Transformation & validation engine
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
    ├── SUPABASE_POSTGRES.md         # Database models & dynamic warehouse schema
    ├── ETL_WORKER.md                # Python ETL Worker daemon & 6-stage pipeline
    ├── POWERBI.md                   # Power BI PostgreSQL connector guide
    └── powerbi/
        └── warehouse_views.sql      # Starter PostgreSQL views for Power BI reporting
```

---

## 4. Quick Start Guide

### Step 1: Environment Setup
```bash
cp .env.example .env
```
Update `.env` with your Supabase credentials (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`).

### Step 2: Start with Docker Compose
```bash
docker compose up --build -d
```

### Step 3: Access Platform Endpoints
- **Frontend UI:** [http://localhost:5173](http://localhost:5173)
- **FastAPI Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **FastAPI Health Endpoint:** [http://localhost:8000/api/health](http://localhost:8000/api/health)

---

## 5. Automated Verification & Testing

```bash
# 1. Backend tests (pytest - 14 tests passing)
.\.venv\Scripts\pytest backend/tests -v

# 2. Spark/processing tests (pytest - 6 tests passing)
.\.venv\Scripts\pytest spark/tests -v

# 3. Frontend production bundle build (passing)
cd frontend && npm run build

# 4. Docker Compose syntax validation (passing)
docker compose config -q
```
