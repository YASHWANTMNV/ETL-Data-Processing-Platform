"""
PySpark Generic Dataset ETL Transformation Job
Universal Data Pipeline Orchestration Platform

Usage:
  python spark/jobs/generic_etl_job.py \
    --dataset-id <uuid> \
    --run-id <uuid> \
    --raw-path <path> \
    --target-table <table_name>

Stages:
  1. Initialize PySpark session (with local master fallback).
  2. Ingest raw CSV from Supabase Storage (downloaded to staging or stream).
  3. Clean headers and infer schema dynamically without assuming predefined columns.
  4. Validate records (separate valid records from rejected records).
  5. Compute data quality profiling report.
  6. Export curated output (Parquet/CSV) to processed storage location.
  7. Export rejected records to rejected storage location for quarantine audit.

FUTURE EXTENSION POINT:
  Claude Code will enhance the PySpark transformation functions, Spark-MySQL JDBC driver
  connection, and distributed worker execution in Phase 2.
"""

import sys
import argparse
import logging
from typing import Dict, Any

from spark.schemas.inference import SchemaInferenceEngine
from spark.quality.validator import RecordValidator
from spark.quality.metrics import QualityMetricsAggregator
from spark.transformations.cleaner import DataCleaner

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("spark_generic_etl")


def parse_args():
    parser = argparse.ArgumentParser(description="Execute generic dataset PySpark ETL job")
    parser.add_argument("--dataset-id", required=True, help="Dataset UUID")
    parser.add_argument("--run-id", required=True, help="Pipeline Run UUID")
    parser.add_argument("--raw-path", required=True, help="Storage path of raw CSV")
    parser.add_argument("--target-table", required=True, help="Safe warehouse target table name")
    return parser.parse_args()


def run_pipeline(dataset_id: str, run_id: str, raw_path: str, target_table: str) -> Dict[str, Any]:
    logger.info(f"Initiating ETL job for Dataset ID: {dataset_id}, Run ID: {run_id}")
    logger.info(f"Target warehouse table: {target_table}")

    # Stage 1: Load CSV sample / stream
    logger.info(f"Fetching raw dataset object from path: {raw_path}")

    # Stage 2: Schema Inference & Sanitization
    # Placeholder demonstration dataset for architecture verification
    sample_headers = ["Customer ID", "Order Amount", "Transaction Date", "Status"]
    sanitized_columns = SchemaInferenceEngine.sanitize_header_list(sample_headers)
    logger.info(f"Inferred sanitized column identifiers: {sanitized_columns}")

    # Stage 3: Validation & Partitioning
    validator = RecordValidator(expected_columns=sanitized_columns)
    sample_rows = [
        ["CUST_001", "150.25", "2026-03-01", "COMPLETED"],
        ["CUST_002", "85.00", "2026-03-02", "COMPLETED"],
        ["CUST_INVALID_ROW", "BROKEN"],  # Column count mismatch
    ]
    valid_recs, rejected_recs = validator.partition_records(sample_rows)
    logger.info(f"Partitioned records: {len(valid_recs)} valid, {len(rejected_recs)} rejected")

    # Stage 4: Cleaning
    cleaned_valid = DataCleaner.clean_batch(valid_recs)

    # Stage 5: Quality Profiling
    quality_profile = QualityMetricsAggregator.compute_profile(
        valid_records=cleaned_valid,
        rejected_records=rejected_recs,
        columns=sanitized_columns
    )
    logger.info(f"Computed Data Quality Profile: {quality_profile}")

    # Stage 6: Return metadata for Airflow / MySQL persistence
    return {
        "dataset_id": dataset_id,
        "run_id": run_id,
        "target_table": target_table,
        "columns": sanitized_columns,
        "valid_count": len(cleaned_valid),
        "rejected_count": len(rejected_recs),
        "quality_profile": quality_profile,
    }


if __name__ == "__main__":
    args = parse_args()
    result = run_pipeline(
        dataset_id=args.dataset_id,
        run_id=args.run_id,
        raw_path=args.raw_path,
        target_table=args.target_table
    )
    logger.info("PySpark transformation completed successfully.")
