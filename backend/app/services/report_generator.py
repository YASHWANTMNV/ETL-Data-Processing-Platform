import json
import csv
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List
import pandas as pd
from app.config import settings
from app.models.dataset import Dataset
from app.models.run import PipelineRun
from app.pipelines.base import TransformationLogItem, QuarantinedRecordItem


class ReportGenerator:
    """
    Generates dataset-wise ETL quality reports and transformation audit logs.
    Outputs:
      1. Machine-readable JSON report
      2. CSV transformation audit log
    """

    @staticmethod
    def generate_report(
        dataset: Dataset,
        run: PipelineRun,
        original_df: pd.DataFrame,
        final_df: pd.DataFrame,
        pipeline_results: Dict[str, Any],
        all_transformation_logs: List[TransformationLogItem],
        all_quarantined_records: List[QuarantinedRecordItem],
        duration_seconds: float,
        status: str,
        processed_file_path: str = None
    ) -> tuple[Path, Path, Dict[str, Any]]:
        """
        Compiles the full Section 12 ETL report, writes JSON and CSV outputs to data/reports/,
        and returns (json_path, csv_path, summary_dict).
        """
        run_short = run.id[:8]
        ds_short = dataset.id[:8]
        timestamp_str = datetime.utcnow().strftime("%Y%m%d_%H%M%S")

        json_filename = f"{ds_short}_{run_short}_report.json"
        csv_filename = f"{ds_short}_{run_short}_transformations.csv"

        json_path = settings.reports_dir / json_filename
        csv_path = settings.reports_dir / csv_filename

        # Section A: Dataset Information
        dataset_info = {
            "dataset_name": dataset.dataset_name,
            "dataset_id": dataset.id,
            "original_filename": dataset.original_filename,
            "upload_date": dataset.upload_timestamp.isoformat() if dataset.upload_timestamp else None,
            "file_format": dataset.file_format,
            "original_row_count": len(original_df),
            "original_column_count": len(original_df.columns),
            "column_names": list(original_df.columns),
        }

        # Section B: Missing Value Analysis
        missing_details = pipeline_results.get("missing_values", {})
        missing_analysis = {
            "total_missing_detected": missing_details.get("total_missing_detected", 0),
            "column_wise_missing": missing_details.get("column_missing_counts", {}),
            "numeric_imputation_method": missing_details.get("numeric_imputation_method", "median"),
            "categorical_imputation_method": missing_details.get("categorical_imputation_method", "mode"),
            "values_corrected": missing_details.get("values_imputed", 0),
            "rows_dropped": missing_details.get("rows_dropped", 0),
        }

        # Section C: Duplicate Analysis
        dup_details = pipeline_results.get("duplicates", {})
        duplicate_analysis = {
            "duplicate_records_detected": dup_details.get("duplicate_records_detected", 0),
            "duplicate_records_removed": dup_details.get("duplicate_records_removed", 0),
            "duplicate_records_quarantined": dup_details.get("duplicate_records_quarantined", 0),
            "identification_method": dup_details.get("identification_method", "Exact match (all columns)"),
            "action_taken": dup_details.get("action_taken", "quarantine"),
        }

        # Section D: Data Type Analysis
        dt_details = pipeline_results.get("data_types", {})
        data_type_analysis = {
            "invalid_values_detected": dt_details.get("invalid_values_detected", 0),
            "values_converted": dt_details.get("values_converted", 0),
            "conversions_summary": dt_details.get("conversions_summary", {}),
        }

        # Section E: Outlier Analysis
        outlier_details = pipeline_results.get("outliers", {})
        outlier_analysis = {
            "total_outliers_flagged": outlier_details.get("total_outliers_flagged", 0),
            "detection_method": outlier_details.get("detection_method", "IQR (multiplier=1.5)"),
            "columns_analyzed": outlier_details.get("columns_analyzed", []),
            "outlier_columns": outlier_details.get("outlier_columns", {}),
        }

        # Section F: Standardization Analysis
        std_details = pipeline_results.get("standardization", {})
        standardization_analysis = {
            "values_modified": std_details.get("values_modified", 0),
            "affected_columns": std_details.get("affected_columns", []),
            "trim_whitespace_applied": std_details.get("trim_whitespace_applied", True),
            "case_transformation": std_details.get("case_transformation", None),
            "category_mappings_applied": std_details.get("category_mappings_applied", []),
        }

        # Section G: Final Dataset Summary
        total_modifications = (
            missing_analysis["values_corrected"]
            + data_type_analysis["values_converted"]
            + standardization_analysis["values_modified"]
        )
        total_removed = duplicate_analysis["duplicate_records_removed"] + missing_analysis["rows_dropped"]
        total_quarantined = len(all_quarantined_records)

        final_summary = {
            "original_row_count": len(original_df),
            "final_row_count": len(final_df),
            "original_column_count": len(original_df.columns),
            "final_column_count": len(final_df.columns),
            "total_modifications": total_modifications,
            "total_removed_records": total_removed,
            "total_quarantined_records": total_quarantined,
            "pipeline_execution_duration_seconds": round(duration_seconds, 2),
            "overall_execution_status": status,
        }

        # Section H: File Information
        def safe_rel(p):
            if not p:
                return None
            path_obj = Path(p)
            try:
                return str(path_obj.relative_to(settings.get_abs_path(".")))
            except Exception:
                return str(path_obj)

        file_info = {
            "raw_dataset_path": safe_rel(dataset.raw_file_path),
            "processed_dataset_path": safe_rel(processed_file_path),
            "report_json_path": safe_rel(json_path),
            "transformations_csv_path": safe_rel(csv_path),
        }

        # Assembled Full Report
        full_report = {
            "report_id": f"REP-{run_short}",
            "generated_at": datetime.utcnow().isoformat(),
            "dataset_information": dataset_info,
            "missing_value_analysis": missing_analysis,
            "duplicate_analysis": duplicate_analysis,
            "data_type_analysis": data_type_analysis,
            "outlier_analysis": outlier_analysis,
            "standardization_analysis": standardization_analysis,
            "final_dataset_summary": final_summary,
            "file_information": file_info,
        }

        # 1. Write JSON Report
        json_path.write_text(json.dumps(full_report, indent=2), encoding="utf-8")

        # 2. Write CSV Transformation Audit Log
        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow([
                "dataset_id",
                "run_id",
                "column_name",
                "row_identifier",
                "original_value",
                "corrected_value",
                "transformation_reason",
                "timestamp",
            ])
            for log_item in all_transformation_logs:
                writer.writerow([
                    dataset.id,
                    run.id,
                    log_item.column_name,
                    log_item.row_identifier,
                    log_item.original_value,
                    log_item.corrected_value,
                    log_item.transformation_reason,
                    datetime.utcnow().isoformat(),
                ])

        return json_path, csv_path, full_report
