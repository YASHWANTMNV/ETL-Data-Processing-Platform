# Migration Notice: Apache Airflow Decommissioned

> [!IMPORTANT]
> **Apache Airflow has been decommissioned and removed from this platform.**
> 
> The architecture was migrated to a high-performance **Dedicated Python ETL Background Worker** utilizing a **PostgreSQL-backed job queue** (`FOR UPDATE SKIP LOCKED`).
> 
> Refer to [docs/ETL_WORKER.md](file:///d:/ETL%20Pipeline/docs/ETL_WORKER.md) for the active background processing specification and 6-stage execution engine documentation.
