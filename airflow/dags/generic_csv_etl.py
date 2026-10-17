"""
DAG: generic_csv_etl
Universal Data Pipeline Orchestration Platform - Core Ingestion & Transformation Workflow.

Workflow Stages:
  1. validate_raw_csv_metadata: Verifies existence and access to raw CSV in Supabase Storage.
  2. execute_pyspark_transformation: Runs PySpark job to profile, clean, split valid/rejected rows,
     and write curated parquet/csv back to cloud storage.
  3. load_curated_mysql_warehouse: Loads valid processed records into a safe dedicated warehouse table.
  4. emit_pipeline_telemetry: Updates metadata database with run status, timings, and quality report.

CRITICAL DESIGN RULES:
  - NEVER pass dataset payload bytes through Airflow XCom. Only pass metadata keys (dataset_id, run_id).
  - Claude Code will extend PySpark transformation logic and warehouse batch loader in the next phase.
"""

from datetime import datetime, timedelta
import logging
from airflow import DAG
from airflow.operators.python import PythonOperator

logger = logging.getLogger("airflow.task")

default_args = {
    "owner": "data-platform",
    "depends_on_past": False,
    "email_on_failure": False,
    "email_on_retry": False,
    "retries": 1,
    "retry_delay": timedelta(minutes=2),
}


def task_validate_raw_csv(**context):
    """
    Task 1: Validates raw CSV storage path and metadata from DAG run configuration.
    Extracts configuration parameters passed by FastAPI trigger.
    """
    dag_run_conf = context.get("dag_run").conf or {}
    dataset_id = dag_run_conf.get("dataset_id")
    run_id = dag_run_conf.get("run_id")
    raw_storage_path = dag_run_conf.get("raw_storage_path")

    if not dataset_id or not run_id:
        raise ValueError(f"Missing mandatory execution parameters in dag_run.conf: {dag_run_conf}")

    logger.info(f"Validating storage location for Dataset ID: {dataset_id}, Run ID: {run_id}")
    logger.info(f"Target raw storage path: {raw_storage_path}")

    # FUTURE INTEGRATION POINT (Claude Code Phase):
    # Verify Supabase object existence and checksum via StorageService abstraction.
    return {
        "dataset_id": dataset_id,
        "run_id": run_id,
        "raw_storage_path": raw_storage_path,
        "validated_at": datetime.utcnow().isoformat(),
    }


def task_execute_pyspark_transformation(**context):
    """
    Task 2: Dispatches PySpark transformation job (spark/jobs/generic_etl_job.py).
    Executes schema inference, null/duplicate detection, and data cleansing.
    """
    ti = context["ti"]
    upstream_meta = ti.xcom_pull(task_ids="validate_raw_csv_metadata")
    dataset_id = upstream_meta["dataset_id"]
    run_id = upstream_meta["run_id"]

    logger.info(f"Dispatching PySpark transformation job for Dataset: {dataset_id}, Run: {run_id}")

    # FUTURE INTEGRATION POINT (Claude Code Phase):
    # Submit Spark job via SparkSubmitOperator or local PySpark runner:
    # spark-submit --master local[*] spark/jobs/generic_etl_job.py --dataset-id {dataset_id} --run-id {run_id}
    logger.info("PySpark transformation scaffolding executed successfully.")
    return {
        "dataset_id": dataset_id,
        "run_id": run_id,
        "processed_path": f"{dataset_id}/runs/{run_id}/processed_output.parquet",
        "rejected_path": f"{dataset_id}/runs/{run_id}/rejected_records.csv",
    }


def task_load_mysql_warehouse(**context):
    """
    Task 3: Ingests curated dataset records into the designated MySQL warehouse table.
    Ensures parameterized table creation (wh_ds_<id>) and transactional batch insert.
    """
    ti = context["ti"]
    transform_meta = ti.xcom_pull(task_ids="execute_pyspark_transformation")
    dataset_id = transform_meta["dataset_id"]
    run_id = transform_meta["run_id"]

    dag_run_conf = context.get("dag_run").conf or {}
    target_table_name = dag_run_conf.get("target_table_name")

    logger.info(f"Loading curated records into warehouse table '{target_table_name}' for Run: {run_id}")

    # FUTURE INTEGRATION POINT (Claude Code Phase):
    # Execute batch copy / load data infile / SQLAlchemy bulk insert into MySQL warehouse.
    logger.info(f"Warehouse load scaffolding executed for table '{target_table_name}'.")
    return {"status": "loaded", "target_table": target_table_name}


with DAG(
    dag_id="generic_csv_etl",
    default_args=default_args,
    description="Generic dataset-agnostic ETL workflow: CSV -> Supabase -> PySpark -> MySQL",
    schedule_interval=None,  # Triggered on-demand via FastAPI backend
    start_date=datetime(2026, 1, 1),
    catchup=False,
    tags=["universal-pipeline", "csv", "pyspark", "mysql"],
) as dag:

    validate_raw = PythonOperator(
        task_id="validate_raw_csv_metadata",
        python_callable=task_validate_raw_csv,
        provide_context=True,
    )

    pyspark_transform = PythonOperator(
        task_id="execute_pyspark_transformation",
        python_callable=task_execute_pyspark_transformation,
        provide_context=True,
    )

    load_warehouse = PythonOperator(
        task_id="load_curated_mysql_warehouse",
        python_callable=task_load_mysql_warehouse,
        provide_context=True,
    )

    # Task dependency graph
    validate_raw >> pyspark_transform >> load_warehouse
