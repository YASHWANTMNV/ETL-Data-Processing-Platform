# MySQL Database & Analytical Warehouse Foundation

## 1. Overview
The platform utilizes **MySQL 8.0** in a dual capacity:
1. **Application Metadata Database:** Stores dataset catalog metadata, schema version history, pipeline execution telemetry, task logs, and data quality profiles.
2. **Analytical Warehouse:** Hosts dataset-specific curated relational tables generated dynamically by PySpark for downstream analysis and Power BI reporting.

---

## 2. Metadata Tables Schema

```mermaid
erDiagram
    datasets ||--o{ dataset_schema_versions : "has schema"
    datasets ||--o{ pipeline_runs : "triggers"
    datasets ||--o{ data_quality_reports : "profiles"
    pipeline_runs ||--o{ pipeline_task_logs : "logs"
    pipeline_runs ||--o{ data_quality_reports : "generates"

    datasets {
        string id PK
        string name
        string original_filename
        bigint file_size_bytes
        string raw_storage_path
        string status
        string target_table_name
        datetime created_at
    }

    dataset_schema_versions {
        string id PK
        string dataset_id FK
        int version_number
        json schema_definition
        string detected_delimiter
        datetime created_at
    }

    pipeline_runs {
        string id PK
        string dataset_id FK
        string airflow_dag_run_id
        string status
        float duration_seconds
        datetime created_at
    }

    pipeline_task_logs {
        string id PK
        string run_id FK
        string task_name
        string status
        datetime started_at
    }

    data_quality_reports {
        string id PK
        string dataset_id FK
        string run_id FK
        bigint total_records
        bigint valid_records
        bigint rejected_records
        json column_statistics
    }
```

---

## 3. Dynamic Warehouse Tables Design

### The Core Architectural Rule
The platform is **dataset-agnostic**. It does **not** assume any fixed business domain (such as retail sales or employee rosters).

To store arbitrary tabular data safely:
1. **Deterministic Table Identifiers:**
   - Table names are generated programmatically: `wh_ds_<hex>`
   - Example: `wh_ds_a1b2c3d4e5f67890abcd`
   - Generated using the UUID of the dataset with hyphens removed.
2. **Safe Identifier Handling & Parameterization:**
   - Table names and column names derived from CSV headers are strictly sanitized against SQL injection.
   - Column names are lowercased and stripped of non-alphanumeric characters (`spark/schemas/inference.py`).
   - Dynamic DDL creation uses safe quoted identifiers.
   - All data values are inserted using parameterized bulk statements or PySpark JDBC batches.

---

## 4. Migrations with Alembic

Database migrations are managed via **Alembic**:
```bash
# Apply pending migrations
alembic upgrade head

# Generate a new migration
alembic revision -m "add_custom_field"
```
Migration scripts are stored under `backend/alembic/versions/`.
