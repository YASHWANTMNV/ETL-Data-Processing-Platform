# Architecture & System Design Specifications

## 1. System Vision & Core Design Principles

The **ETL Data Processing Platform (v2.0 – Advanced Data Intelligence)** is a local, lightweight, dataset-agnostic data engineering system. It removes cloud dependencies and container orchestration in favor of a clean, reliable, and verifiable local architecture.

### Core Architectural Principles
1. **Local & Cloud-Free:** Executes entirely on the local developer machine without cloud services (Supabase, AWS), distributed engines (Airflow, Spark), or mandatory Docker orchestration.
2. **Immutable Raw Data:** Original uploaded CSV and Excel files are stored immutably in `data/raw/` with collision-safe unique filenames. They are never altered or overwritten.
3. **Sequential Pipeline Execution:** Registered pipelines execute in strict priority sequence:
   $$\text{Missing Values} \rightarrow \text{Duplicates} \rightarrow \text{Data Types} \rightarrow \text{Outliers} \rightarrow \text{Standardization} \rightarrow \text{Validation}$$
4. **Cell-Level Audit Logging:** Every individual modification is recorded with column name, row identifier, before-value, after-value, and transformation reason.
5. **Non-Destructive Outlier Flagging:** Outliers are detected using Tukey's Interquartile Range (IQR) method and flagged for review without silent record deletion.
6. **Separated Storage Tiers:** Distinct directories for `raw`, `processed`, `reports`, and `quarantine`.
7. **Power BI Ready:** Processed datasets and MySQL tables are formatted for immediate consumption in Microsoft Power BI Desktop.
8. **Non-Destructive Phase 1 Intelligence:** Advanced Data Profiling, Configurable Allowlisted Quality Rules (`NOT_NULL`, `UNIQUE`, `RANGE`, `REGEX`, `DATA_TYPE`, `MIN_LENGTH`, `MAX_LENGTH`, `ALLOWED_VALUES`), Weighted Quality Scoring (`CRITICAL=3, WARNING=2, INFO=1`), and Deterministic Quality Insights execute read-only without ever mutating raw or processed files.

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph UI ["Frontend Tier (React + Vite + TypeScript)"]
        DASH["DashboardPage (Overview & KPIs)"]
        UPL["UploadPage (Dedicated CSV/XLSX Upload)"]
        DS["DatasetsPage (Dataset Registry & Catalog)"]
        PIPE["PipelinesPage (Pipeline Registry & Config)"]
        PROC["ProcessingPage (ETL Engine Execution)"]
        REP["ReportsPage (Quality & Audit Reports)"]
        PROF["DataProfilingPage (/profiling)"]
        QRULES["QualityRulesPage (/quality-rules)"]
        QDASH["QualityDashboardPage (/quality-dashboard)"]
    end

    subgraph API ["Backend API Tier (FastAPI + Uvicorn)"]
        R_DS["/api/datasets/*"]
        R_PIPE["/api/pipelines/*"]
        R_EXEC["/api/datasets/{id}/process & /api/runs/*"]
        R_REP["/api/reports/*"]
        R_PROF["/api/datasets/{id}/profile & /api/profiles/*"]
        R_QR["/api/quality-rules/* & /api/datasets/{id}/quality-check"]
        R_QS["/api/datasets/{id}/quality-score & /quality-insights"]
    end

    subgraph ENGINE ["ETL Engine (Sequential Python Pipelines)"]
        EXT["Extract (Robust CSV/XLSX Parser)"]
        P1["1. Missing Value Imputation"]
        P2["2. Duplicate Detection & Quarantine"]
        P3["3. Data Type Coercion"]
        P4["4. IQR Outlier Detection"]
        P5["5. Whitespace & Casing Standardization"]
        P6["6. Rule Validation & Constraint Checks"]
        PUB["Publish (Atomic Write to Processed)"]
        EXT --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> PUB
    end

    subgraph STORAGE ["Local Storage Tier"]
        RAW["data/raw/"]
        PROCESSED["data/processed/"]
        REPORTS["data/reports/ (JSON & CSV)"]
        QUARANTINE["data/quarantine/"]
    end

    subgraph DB ["Database Tier (MySQL 8.0)"]
        T_DS[("datasets")]
        T_REG[("pipeline_registry")]
        T_RUNS[("pipeline_runs")]
        T_DET[("pipeline_run_details")]
        T_REP[("data_quality_reports")]
        T_LOG[("transformation_logs")]
        T_QUAR[("quarantined_records")]
        T_PROF[("dataset_profiles & column_profiles")]
        T_QRULES[("quality_rules")]
        T_QRES[("quality_rule_results & quality_assessments")]
    end

    subgraph BI ["Analytics Tier (Power BI Desktop)"]
        PBI_MYSQL["MySQL Connector (DirectQuery / Import)"]
        PBI_FILES["Folder / Processed CSV Connector"]
    end

    UI -->|REST / JSON| API
    API -->|Metadata CRUD| DB
    API -->|Execute| ENGINE
    ENGINE -->|Read Raw| RAW
    ENGINE -->|Write Cleaned| PROCESSED
    ENGINE -->|Write Reports| REPORTS
    ENGINE -->|Write Rejected| QUARANTINE
    ENGINE -->|Write Logs & Stats| DB

    DB --> PBI_MYSQL
    PROCESSED --> PBI_FILES
```

---

## 3. Data Processing Lifecycle

```
[Upload Request]
       |
       v
[File Validation] ---> Verify extension (.csv, .xlsx) and size (<= 100MB)
       |
       v
[Raw Storage] -------> Write immutable copy to data/raw/<uuid>_<filename>
       |
       v
[MySQL Register] ----> Insert row into `datasets` with 'uploaded' status
       |
       v
[ETL Trigger] -------> Load DataFrame into memory
       |
       +---> Stage 1: Impute missing values (Mean/Median/Mode/Constant)
       |
       +---> Stage 2: Identify exact and key duplicates (Quarantine duplicates)
       |
       +---> Stage 3: Coerce datatypes (Numeric, ISO-8601 dates)
       |
       +---> Stage 4: Detect outliers via IQR (Flag without deleting)
       |
       +---> Stage 5: Trim whitespace, standardize casing, map categories
       |
       +---> Stage 6: Enforce required columns, nullability, email formats
       |
       v
[Atomic Publication] -> Write cleaned dataset to data/processed/processed_<filename>
       |
       v
[Reports & Audit] ----> Write JSON quality report & CSV transformation log to data/reports/
       |
       v
[MySQL Update] -------> Update `datasets.processing_status` = 'completed'
```
