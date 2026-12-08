# Microsoft Power BI Desktop Integration Guide

## 1. Overview
Microsoft Power BI Desktop serves as the visual analytics and business intelligence tier for the **ETL Data Processing Platform**. 

You can connect Power BI to:
1. **Local MySQL Database (`etl_platform`):** Real-time queries for ingestion metrics, pipeline execution durations, data quality reports, and transformation audit trails.
2. **Processed Data Directory (`data/processed/`):** Cleaned, standardized CSV files ready for star-schema modeling and executive dashboards.

---

## 2. Connecting to Local MySQL 8.0

### Prerequisites
- MySQL Connector/NET (installed with MySQL or via Power BI prompt).

### Steps
1. Open **Power BI Desktop**.
2. Click **Get Data** &rarr; Select **MySQL database** &rarr; Click **Connect**.
3. In the MySQL database dialog:
   - **Server:** `127.0.0.1:3306` (or `localhost:3306`)
   - **Database:** `etl_platform`
   - **Data Connectivity mode:**
     - Select **Import** for in-memory VertiPaq caching and fast dashboard rendering.
     - Select **DirectQuery** if you want visual queries pushed directly to MySQL in real time.
4. Enter MySQL credentials:
   - **User name:** `root` (or configured user)
   - **Password:** `<your_mysql_password>`
5. In the **Navigator** pane, select the target tables:
   - `datasets`: Catalog of datasets, format, row/column counts, and status.
   - `pipeline_runs`: Execution start, end, duration (ms), and statuses.
   - `pipeline_run_details`: Per-pipeline breakdown (detected, modified, removed, flagged).
   - `data_quality_reports`: Original vs. final row counts, missing values, duplicates, outliers.
   - `transformation_logs`: Full cell-by-cell audit trail.
6. Click **Transform Data** (Power Query) or **Load**.

---

## 3. Recommended Power BI Data Model

In Power BI Model View, create the following 1-to-many (`1:*`) relationships:

```
[datasets] (1) --------< (*) [pipeline_runs]
                                   |
         +-------------------------+-------------------------+
         | (1)                                               | (1)
         v (*)                                               v (*)
[pipeline_run_details]                             [data_quality_reports]
                                                             | (1)
                                                             v (*)
                                                   [transformation_logs]
```

### Useful DAX Measures
```dax
// Total Datasets Ingested
TotalDatasets = COUNTROWS(datasets)

// Total Completed Runs
CompletedRuns = CALCULATE(COUNTROWS(pipeline_runs), pipeline_runs[status] = "completed")

// Average Processing Duration in Seconds
AvgDurationSec = AVERAGE(pipeline_runs[execution_duration]) / 1000

// Data Retention Rate (%)
RowRetentionRate = 
DIVIDE(
    SUM(data_quality_reports[final_rows]),
    SUM(data_quality_reports[original_rows]),
    1.0
)

// Total Missing Values Remediated
TotalMissingRemediated = SUM(data_quality_reports[missing_values_detected])

// Total Duplicates Isolated
TotalDuplicatesIsolated = SUM(data_quality_reports[duplicates_detected])
```

---

## 4. Ingesting Cleaned Datasets from `data/processed/`

To visualize the actual cleaned business data:
1. In Power BI Desktop, click **Get Data** &rarr; **Text/CSV** (for a single dataset) or **Folder** (for automated folder combination).
2. Browse to:
   ```
   D:\ETL Pipeline\data\processed
   ```
3. Power BI will read the clean UTF-8 comma-separated files directly with inferred datatypes.
4. Create relationships between your domain records and `datasets[id]` to cross-filter business analytics with ETL quality metrics.

---

## 5. Pre-Built Dashboard Visuals

### Dashboard Page 1: Platform Health & Execution Overview
- **Card KPI Visuals:** Total Datasets, Total Runs, Success Rate (%), Avg Execution Duration.
- **Bar Chart:** Processing Duration by Dataset Name.
- **Donut Chart:** Run Status Breakdown (`completed` vs. `failed`).
- **Table Visual:** Recent Pipeline Runs with timestamps and duration.

### Dashboard Page 2: Data Quality & Cleansing Audit
- **Gauge Visual:** Row Retention Percentage ($Final / Original$).
- **Stacked Column Chart:** Missing Values, Duplicates, and Outliers detected per Dataset.
- **Matrix Visual:** Transformation Audit Log displaying:
  - Rows: `column_name`, `transformation_reason`
  - Values: Count of modifications
- **Drill-Through Table:** Row Identifier, Original Value, Corrected Value, Reason.


---

## 6. ETL Platform 2.0 Phase 1 Analytics Tables

In addition to foundational pipeline logs, Power BI can import these additive MySQL tables directly from `etl_platform`:
- `dataset_profiles` & `column_profiles`: Track completeness, duplicate density, null percentages, and schema distributions across raw vs. processed files.
- `quality_rules`, `quality_assessments`, & `quality_rule_results`: Visualize weighted quality scores (`overall_score`), rule compliance trends over time (`quality_assessments[created_at]`), and failure rates by column or severity (`CRITICAL`, `WARNING`, `INFO`).

### Additional DAX Measures (v2.0)
```dax
// Latest Weighted Quality Score
LatestQualityScore = AVERAGE(quality_assessments[overall_score])

// Total Active Quality Rules
ActiveQualityRules = CALCULATE(COUNTROWS(quality_rules), quality_rules[enabled] = TRUE())

// Total Critical Rule Violations
CriticalViolations =
CALCULATE(
    SUM(quality_rule_results[failed_count]),
    RELATED(quality_rules[severity]) = "CRITICAL"
)
```
