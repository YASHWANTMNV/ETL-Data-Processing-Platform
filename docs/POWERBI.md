# Microsoft Power BI Integration & Supabase Warehouse Data Model

## 1. Overview
Microsoft Power BI Desktop serves as the analytical business intelligence tier for the **Universal Data Pipeline Orchestration Platform**. It connects directly to the **Supabase PostgreSQL** database and analytical warehouse to visualize ingestion metrics, data quality profiles, worker execution telemetry, and dataset-specific curated warehouse tables (`wh_ds_*`).

---

## 2. Power BI Connector: Native PostgreSQL Mode

### DirectQuery & Import Support
Unlike MySQL connectors, the native **Power BI PostgreSQL Connector** natively supports both:
1. **Import Mode:** Loads curated tables and views into Power BI's in-memory VertiPaq engine for high-speed offline visualization and scheduled refreshes.
2. **DirectQuery Mode:** Sends real-time queries to Supabase PostgreSQL on every visual update without duplicating data storage.

> [!TIP]
> For heavy analytical dashboards, **Import mode** with scheduled refresh (e.g. hourly) provides maximum responsiveness. For real-time monitoring of active pipeline jobs, **DirectQuery mode** provides immediate reflection of worker updates.

---

## 3. Power BI Star Schema Data Model

The analytical data model separates **platform execution telemetry** from **dataset-specific business records**.

```mermaid
erDiagram
    vw_powerbi_dataset_catalog ||--o{ vw_powerbi_pipeline_history : "executes"
    vw_powerbi_dataset_catalog ||--o{ vw_powerbi_data_quality_summary : "profiled by"
    vw_powerbi_pipeline_history ||--o{ vw_powerbi_data_quality_summary : "produces"
```

### Analytical Views in Supabase PostgreSQL
1. `vw_powerbi_platform_kpis`: High-level summary of total datasets, cumulative runs, success/failure counts, and curated rows.
2. `vw_powerbi_dataset_catalog`: Metadata attributes, file sizes, inferred delimiters, and warehouse target table mappings.
3. `vw_powerbi_pipeline_history`: Pipeline run identifiers, job ID, worker ID, execution durations, timestamps, and error messages.
4. `vw_powerbi_data_quality_summary`: Record validation breakdown (total scanned, valid records, rejected records, duplicate rows, missing values percentage).
5. `wh_ds_<id>`: Dataset-specific curated tables containing the transformed domain records loaded by the ETL worker.

---

## 4. Connection Guide for Power BI Desktop

1. Open **Power BI Desktop**.
2. Click **Get Data** -> Select **PostgreSQL database** -> Click **Connect**.
3. Enter Connection Parameters:
   - **Server:** `aws-0-ap-northeast-1.pooler.supabase.com:6543` (or direct Supabase host)
   - **Database:** `postgres`
   - **Data Connectivity Mode:** `Import` or `DirectQuery`
4. Enter Credentials:
   - **User name:** `postgres.txnsjmgazynpcqrqwvfm`
   - **Password:** `<supabase_db_password>`
   - **Encryption:** Enable SSL / Encrypted connection
5. In the Navigator window, select the analytical views:
   - `vw_powerbi_platform_kpis`
   - `vw_powerbi_dataset_catalog`
   - `vw_powerbi_pipeline_history`
   - `vw_powerbi_data_quality_summary`
6. Click **Load** to import data into Power BI.

---

## 5. Dashboard Pages

### Page 1: Pipeline Orchestration & Health
- KPI Cards: Total Datasets, Cumulative Ingested Rows, Average Pipeline Duration.
- Donut Chart: Pipeline Runs by Status (`success`, `failed`, `running`, `queued`).
- Historical Bar Chart: Runs over time grouped by trigger type.
- Diagnostic Table: Failed runs showing Job ID, Worker ID, and error excerpt.

### Page 2: Data Quality & Ingestion Profiling
- Quality Pass Rate Gauge (`valid_records / total_records`).
- Stacked Bar Chart: Valid vs. Rejected records per dataset.
- Scatter Plot: Missing Value count vs. File Size.
- Detail Matrix: Column-level null percentages and cardinality.

### Page 3: Dataset Deep Dive & Inferred Schema
- Interactive Slicer: Select dataset by name.
- Overview Card: File size, target Supabase table (`wh_ds_*`), inferred delimiter.
- Curated Warehouse Records: Direct view into the loaded domain table.
