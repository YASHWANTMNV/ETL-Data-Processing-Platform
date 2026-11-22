"""
SQLite to Supabase PostgreSQL Migration Utility
Universal Data Pipeline Orchestration Platform

Migrates existing local development metadata and history into Supabase PostgreSQL:
  - datasets
  - dataset_schema_versions
  - pipeline_runs
  - pipeline_jobs
  - pipeline_task_logs
  - data_quality_reports

Usage:
    python backend/scripts/migrate_sqlite_to_postgres.py [--sqlite-path pipeline_platform.db]
"""

import sys
import os
import argparse
import sqlite3
from pathlib import Path
from datetime import datetime

# Add project root and backend to path
script_dir = Path(__file__).resolve().parent
backend_dir = script_dir.parent
project_root = backend_dir.parent
for p in [str(backend_dir), str(project_root)]:
    if p not in sys.path:
        sys.path.insert(0, p)

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker
from app.core.config import settings
from app.core.logging import logger
from app.db.models.dataset import Dataset
from app.db.models.dataset_schema import DatasetSchemaVersion
from app.db.models.pipeline_run import PipelineRun
from app.db.models.pipeline_job import PipelineJob
from app.db.models.task_log import PipelineTaskLog
from app.db.models.quality_report import DataQualityReport


def migrate(sqlite_file: Path) -> None:
    if not sqlite_file.exists():
        logger.info(f"No local SQLite database found at '{sqlite_file}'. Nothing to migrate.")
        return

    if not settings.is_supabase_db_configured:
        logger.error(
            "Supabase PostgreSQL is not configured. Please set SUPABASE_DB_URL with your "
            "actual password in .env before migrating."
        )
        return

    logger.info(f"Connecting to target Supabase PostgreSQL: {settings.DATABASE_URL.split('@')[-1]}")
    pg_engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
    PgSession = sessionmaker(bind=pg_engine)
    pg_db = PgSession()

    sqlite_conn = sqlite3.connect(str(sqlite_file))
    sqlite_conn.row_factory = sqlite3.Row
    s_cur = sqlite_conn.cursor()

    try:
        # 1. Datasets
        s_cur.execute("SELECT * FROM datasets")
        datasets = s_cur.fetchall()
        migrated_ds = 0
        for row in datasets:
            exists = pg_db.scalar(select(Dataset).where(Dataset.id == row["id"]))
            if not exists:
                ds = Dataset(
                    id=row["id"],
                    name=row["name"],
                    description=row["description"],
                    original_filename=row["original_filename"],
                    file_size_bytes=row["file_size_bytes"],
                    raw_storage_path=row["raw_storage_path"],
                    processed_storage_path=row["processed_storage_path"],
                    rejected_storage_path=row["rejected_storage_path"],
                    status=row["status"],
                    row_count=row["row_count"],
                    column_count=row["column_count"],
                    target_table_name=row["target_table_name"],
                    created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                    updated_at=datetime.fromisoformat(row["updated_at"]) if isinstance(row["updated_at"], str) else row["updated_at"],
                )
                pg_db.add(ds)
                migrated_ds += 1
        pg_db.commit()
        logger.info(f"Migrated {migrated_ds} / {len(datasets)} datasets.")

        # 2. Schema Versions
        s_cur.execute("SELECT * FROM dataset_schema_versions")
        schemas = s_cur.fetchall()
        migrated_sc = 0
        import json
        for row in schemas:
            exists = pg_db.scalar(select(DatasetSchemaVersion).where(DatasetSchemaVersion.id == row["id"]))
            if not exists:
                sc_def = json.loads(row["schema_definition"]) if isinstance(row["schema_definition"], str) else row["schema_definition"]
                sc = DatasetSchemaVersion(
                    id=row["id"],
                    dataset_id=row["dataset_id"],
                    version_number=row["version_number"],
                    schema_definition=sc_def,
                    detected_delimiter=row["detected_delimiter"],
                    detected_encoding=row["detected_encoding"],
                    has_header=bool(row["has_header"]),
                    created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                )
                pg_db.add(sc)
                migrated_sc += 1
        pg_db.commit()
        logger.info(f"Migrated {migrated_sc} / {len(schemas)} schema versions.")

        # 3. Pipeline Runs
        s_cur.execute("SELECT * FROM pipeline_runs")
        runs = s_cur.fetchall()
        migrated_runs = 0
        for row in runs:
            exists = pg_db.scalar(select(PipelineRun).where(PipelineRun.id == row["id"]))
            if not exists:
                run = PipelineRun(
                    id=row["id"],
                    dataset_id=row["dataset_id"],
                    job_id=row["job_id"] if "job_id" in row.keys() else None,
                    worker_id=row["worker_id"] if "worker_id" in row.keys() else None,
                    status=row["status"],
                    trigger_type=row["trigger_type"],
                    started_at=datetime.fromisoformat(row["started_at"]) if row["started_at"] and isinstance(row["started_at"], str) else row["started_at"],
                    completed_at=datetime.fromisoformat(row["completed_at"]) if row["completed_at"] and isinstance(row["completed_at"], str) else row["completed_at"],
                    duration_seconds=row["duration_seconds"],
                    error_message=row["error_message"],
                    created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                    updated_at=datetime.fromisoformat(row["updated_at"]) if isinstance(row["updated_at"], str) else row["updated_at"],
                )
                pg_db.add(run)
                migrated_runs += 1
        pg_db.commit()
        logger.info(f"Migrated {migrated_runs} / {len(runs)} pipeline runs.")

        # 4. Pipeline Jobs
        try:
            s_cur.execute("SELECT * FROM pipeline_jobs")
            jobs = s_cur.fetchall()
            migrated_jobs = 0
            for row in jobs:
                exists = pg_db.scalar(select(PipelineJob).where(PipelineJob.id == row["id"]))
                if not exists:
                    payload = json.loads(row["payload"]) if row["payload"] and isinstance(row["payload"], str) else row["payload"]
                    job = PipelineJob(
                        id=row["id"],
                        run_id=row["run_id"],
                        dataset_id=row["dataset_id"],
                        status=row["status"],
                        priority=row["priority"],
                        retry_count=row["retry_count"],
                        max_retries=row["max_retries"],
                        worker_id=row["worker_id"],
                        payload=payload,
                        error_message=row["error_message"],
                        created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                        started_at=datetime.fromisoformat(row["started_at"]) if row["started_at"] and isinstance(row["started_at"], str) else row["started_at"],
                        completed_at=datetime.fromisoformat(row["completed_at"]) if row["completed_at"] and isinstance(row["completed_at"], str) else row["completed_at"],
                    )
                    pg_db.add(job)
                    migrated_jobs += 1
            pg_db.commit()
            logger.info(f"Migrated {migrated_jobs} / {len(jobs)} pipeline jobs.")
        except sqlite3.OperationalError:
            pass  # Table might not exist in older sqlite DB

        # 5. Task Logs
        s_cur.execute("SELECT * FROM pipeline_task_logs")
        tasks = s_cur.fetchall()
        migrated_tasks = 0
        for row in tasks:
            exists = pg_db.scalar(select(PipelineTaskLog).where(PipelineTaskLog.id == row["id"]))
            if not exists:
                t = PipelineTaskLog(
                    id=row["id"],
                    run_id=row["run_id"],
                    task_name=row["task_name"],
                    status=row["status"],
                    started_at=datetime.fromisoformat(row["started_at"]) if row["started_at"] and isinstance(row["started_at"], str) else row["started_at"],
                    completed_at=datetime.fromisoformat(row["completed_at"]) if row["completed_at"] and isinstance(row["completed_at"], str) else row["completed_at"],
                    records_processed=row["records_processed"],
                    records_rejected=row["records_rejected"],
                    log_excerpt=row["log_excerpt"],
                    created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                )
                pg_db.add(t)
                migrated_tasks += 1
        pg_db.commit()
        logger.info(f"Migrated {migrated_tasks} / {len(tasks)} task logs.")

        # 6. Quality Reports
        s_cur.execute("SELECT * FROM data_quality_reports")
        reports = s_cur.fetchall()
        migrated_qrs = 0
        for row in reports:
            exists = pg_db.scalar(select(DataQualityReport).where(DataQualityReport.id == row["id"]))
            if not exists:
                col_stats = json.loads(row["column_statistics"]) if isinstance(row["column_statistics"], str) else row["column_statistics"]
                v_rules = json.loads(row["validation_rules_applied"]) if isinstance(row["validation_rules_applied"], str) else row["validation_rules_applied"]
                qr = DataQualityReport(
                    id=row["id"],
                    dataset_id=row["dataset_id"],
                    run_id=row["run_id"],
                    total_records=row["total_records"],
                    valid_records=row["valid_records"],
                    rejected_records=row["rejected_records"],
                    duplicate_rows=row["duplicate_rows"],
                    missing_values_count=row["missing_values_count"],
                    column_statistics=col_stats,
                    validation_rules_applied=v_rules,
                    created_at=datetime.fromisoformat(row["created_at"]) if isinstance(row["created_at"], str) else row["created_at"],
                )
                pg_db.add(qr)
                migrated_qrs += 1
        pg_db.commit()
        logger.info(f"Migrated {migrated_qrs} / {len(reports)} data quality reports.")

        logger.info("Successfully completed metadata migration from SQLite to Supabase PostgreSQL!")

    except Exception as e:
        pg_db.rollback()
        logger.error(f"Migration error: {e}", exc_info=True)
    finally:
        sqlite_conn.close()
        pg_db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate local SQLite database to Supabase PostgreSQL")
    parser.add_argument("--sqlite-path", default="pipeline_platform.db", help="Path to local sqlite database file")
    args = parser.parse_args()

    sqlite_path = Path(args.sqlite_path)
    if not sqlite_path.is_absolute():
        sqlite_path = project_root / sqlite_path

    migrate(sqlite_path)
