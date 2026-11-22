import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List
import pandas as pd
from sqlalchemy.orm import Session
from app.config import settings
from app.models.dataset import Dataset
from app.models.run import PipelineRun, PipelineRunDetail
from app.models.report import DataQualityReport
from app.models.log import TransformationLog
from app.models.quarantine import QuarantinedRecord
from app.services.pipeline_registry import PipelineRegistryService
from app.services.report_generator import ReportGenerator
from app.utils.file_utils import (
    read_dataset_into_df,
    save_dataset_from_df,
    sanitize_filename,
)


class ETLEngine:
    """
    Centralized ETL Processing Engine.
    Coordinates the pipeline workflow:
      EXTRACT -> PROFILE -> TRANSFORM -> VALIDATE -> LOAD -> REPORT
    """

    def __init__(self, db: Session):
        self.db = db
        self.registry_service = PipelineRegistryService(db)

    def execute_pipeline_for_dataset(self, dataset_id: str) -> PipelineRun:
        """
        Executes all enabled registered pipelines sequentially for the given dataset.
        Maintains transaction boundaries, audit logs, and data quality reports.
        """
        dataset = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        raw_path_obj = Path(dataset.raw_file_path)
        raw_file_path = raw_path_obj if raw_path_obj.is_absolute() else settings.get_abs_path(dataset.raw_file_path)
        if not raw_file_path.exists():
            raise FileNotFoundError(f"Raw file for dataset '{dataset_id}' does not exist on disk.")

        # 1. Initialize PipelineRun
        run_id = str(uuid.uuid4())
        run = PipelineRun(
            id=run_id,
            dataset_id=dataset.id,
            status="running",
            started_at=datetime.utcnow(),
            completed_at=None,
            execution_duration=None,
            error_message=None,
        )
        self.db.add(run)
        dataset.processing_status = "processing"
        self.db.commit()

        start_time = time.time()
        pipeline_results_dict: Dict[str, Any] = {}
        all_transformation_logs = []
        all_quarantined_records = []

        try:
            # 2. EXTRACT: Read raw dataset into DataFrame
            original_df = read_dataset_into_df(raw_file_path)
            current_df = original_df.copy()

            # 3. Discover enabled registered pipelines
            enabled_pipelines = self.registry_service.get_enabled_pipelines()

            # 4. SEQUENTIAL EXECUTION
            for reg_model, pipeline_inst in enabled_pipelines:
                config = reg_model.configuration or {}
                result = pipeline_inst.run(current_df, config=config)

                # Check for critical pipeline failure
                if result.execution_status == "failed":
                    raise RuntimeError(result.error_message or f"Pipeline '{reg_model.pipeline_name}' failed.")

                # Record detail
                detail = PipelineRunDetail(
                    id=str(uuid.uuid4()),
                    run_id=run.id,
                    pipeline_id=reg_model.id,
                    detected_count=result.detected_count,
                    modified_count=result.modified_count,
                    removed_count=result.removed_count,
                    flagged_count=result.flagged_count,
                    execution_status=result.execution_status,
                    execution_details=result.execution_details,
                )
                self.db.add(detail)

                # Persist transformation logs
                for log_item in result.transformation_logs:
                    all_transformation_logs.append(log_item)
                    db_log = TransformationLog(
                        id=str(uuid.uuid4()),
                        dataset_id=dataset.id,
                        run_id=run.id,
                        pipeline_id=reg_model.id,
                        column_name=log_item.column_name,
                        row_identifier=log_item.row_identifier,
                        original_value=log_item.original_value,
                        corrected_value=log_item.corrected_value,
                        transformation_reason=log_item.transformation_reason,
                    )
                    self.db.add(db_log)

                # Persist quarantined records
                for q_item in result.quarantined_records:
                    all_quarantined_records.append(q_item)
                    db_q = QuarantinedRecord(
                        id=str(uuid.uuid4()),
                        dataset_id=dataset.id,
                        run_id=run.id,
                        original_record=q_item.original_record,
                        quarantine_reason=q_item.quarantine_reason,
                    )
                    self.db.add(db_q)

                # Advance DataFrame
                current_df = result.df
                pipeline_results_dict[reg_model.module_name] = result.execution_details

            # 5. LOAD: Publish processed output to data/processed/
            safe_base_name = sanitize_filename(dataset.original_filename)
            processed_fname = f"{dataset.id[:8]}_{run.id[:8]}_{safe_base_name}_cleaned.csv"
            processed_file_path = settings.processed_dir / processed_fname
            save_dataset_from_df(current_df, processed_file_path)

            rel_processed_path = str(processed_file_path)
            try:
                rel_processed_path = str(processed_file_path.relative_to(settings.get_abs_path(".")))
            except Exception:
                pass
            dataset.processed_file_path = rel_processed_path
            dataset.row_count = len(current_df)
            dataset.column_count = len(current_df.columns)
            dataset.processing_status = "completed"

            # 6. Save quarantined records to CSV if any
            if all_quarantined_records:
                quarantine_fname = f"{dataset.id[:8]}_{run.id[:8]}_quarantined.csv"
                quarantine_file_path = settings.quarantine_dir / quarantine_fname
                q_df = pd.DataFrame([
                    {"quarantine_reason": q.quarantine_reason, **q.original_record}
                    for q in all_quarantined_records
                ])
                q_df.to_csv(quarantine_file_path, index=False, encoding="utf-8")

            duration_seconds = time.time() - start_time

            # 7. REPORT: Generate full JSON & CSV reports
            json_path, csv_path, full_report = ReportGenerator.generate_report(
                dataset=dataset,
                run=run,
                original_df=original_df,
                final_df=current_df,
                pipeline_results=pipeline_results_dict,
                all_transformation_logs=all_transformation_logs,
                all_quarantined_records=all_quarantined_records,
                duration_seconds=duration_seconds,
                status="completed",
                processed_file_path=rel_processed_path,
            )

            # 8. Create DataQualityReport record
            missing_det = pipeline_results_dict.get("missing_values", {}).get("total_missing_detected", 0)
            dup_det = pipeline_results_dict.get("duplicates", {}).get("duplicate_records_detected", 0)
            inv_det = pipeline_results_dict.get("data_types", {}).get("invalid_values_detected", 0)
            out_det = pipeline_results_dict.get("outliers", {}).get("total_outliers_flagged", 0)

            rel_report_path = str(json_path)
            try:
                rel_report_path = str(json_path.relative_to(settings.get_abs_path(".")))
            except Exception:
                pass

            quality_report = DataQualityReport(
                id=str(uuid.uuid4()),
                dataset_id=dataset.id,
                run_id=run.id,
                original_rows=len(original_df),
                final_rows=len(current_df),
                original_columns=len(original_df.columns),
                final_columns=len(current_df.columns),
                missing_values_detected=missing_det,
                duplicates_detected=dup_det,
                invalid_values_detected=inv_det,
                outliers_detected=out_det,
                quality_summary=full_report.get("final_dataset_summary", {}),
                report_path=rel_report_path,
            )
            self.db.add(quality_report)

            # Finalize run status
            run.status = "completed"
            run.completed_at = datetime.utcnow()
            run.execution_duration = round(duration_seconds, 2)
            run.error_message = None
            self.db.commit()
            self.db.refresh(run)

            return run

        except Exception as exc:
            self.db.rollback()
            duration_seconds = time.time() - start_time

            # Update run to failed
            failed_run = self.db.query(PipelineRun).filter(PipelineRun.id == run.id).first()
            if failed_run:
                failed_run.status = "failed"
                failed_run.completed_at = datetime.utcnow()
                failed_run.execution_duration = round(duration_seconds, 2)
                failed_run.error_message = str(exc)
                self.db.commit()

            # Update dataset status to failed without touching raw data
            ds = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
            if ds:
                ds.processing_status = "failed"
                self.db.commit()

            raise exc
