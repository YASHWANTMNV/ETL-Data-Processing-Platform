from typing import Dict, Any, List
import pandas as pd
from app.pipelines.base import BasePipeline, PipelineResult, TransformationLogItem, QuarantinedRecordItem


class DuplicateDetector(BasePipeline):
    """
    Detects exact duplicate records across all columns or key columns.
    Quarantines or removes duplicate rows without silent data loss.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-duplicates",
            module_name="duplicates",
            pipeline_name="Duplicate Detector"
        )

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        key_columns = config.get("key_columns", [])
        action = config.get("action", "quarantine")  # "quarantine" or "remove" or "flag_only"

        df_out = df.copy()
        detected_count = 0
        removed_count = 0
        quarantined_records: List[QuarantinedRecordItem] = []
        transformation_logs: List[TransformationLogItem] = []
        logs_truncated = False

        subset_cols = [c for c in key_columns if c in df_out.columns] if key_columns else None
        duplicate_mask = df_out.duplicated(subset=subset_cols, keep="first")
        detected_count = int(duplicate_mask.sum())

        if detected_count > 0:
            duplicate_indices = df_out.index[duplicate_mask].tolist()
            duplicate_rows_df = df_out.loc[duplicate_mask]

            # Record duplicates in quarantine list
            for idx, row in duplicate_rows_df.iterrows():
                row_dict = {str(k): (None if pd.isna(v) else v) for k, v in row.to_dict().items()}
                key_desc = f"columns [{', '.join(subset_cols)}]" if subset_cols else "all columns"
                reason = f"Duplicate record detected based on {key_desc} (matches an earlier row)"

                quarantined_records.append(
                    QuarantinedRecordItem(
                        original_record=row_dict,
                        quarantine_reason=reason
                    )
                )

                if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                    transformation_logs.append(
                        TransformationLogItem(
                            column_name="RECORD",
                            row_identifier=f"Row {idx + 1}",
                            original_value="Duplicate Row",
                            corrected_value="Quarantined" if action == "quarantine" else "Removed",
                            transformation_reason=reason
                        )
                    )
                else:
                    logs_truncated = True

            # If action is quarantine or remove, filter them out from curated df_out
            if action in ("quarantine", "remove"):
                removed_count = detected_count
                df_out = df_out.loc[~duplicate_mask].reset_index(drop=True)

        execution_details = {
            "duplicate_records_detected": detected_count,
            "duplicate_records_removed": removed_count if action == "remove" else 0,
            "duplicate_records_quarantined": len(quarantined_records) if action == "quarantine" else 0,
            "identification_method": f"Key columns ({subset_cols})" if subset_cols else "Exact match (all columns)",
            "action_taken": action,
            "logs_truncated": logs_truncated,
        }

        return PipelineResult(
            df=df_out,
            detected_count=detected_count,
            modified_count=0,
            removed_count=removed_count,
            flagged_count=detected_count if action == "flag_only" else 0,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=transformation_logs,
            quarantined_records=quarantined_records,
            logs_truncated=logs_truncated,
        )
