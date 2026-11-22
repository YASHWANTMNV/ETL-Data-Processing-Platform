import re
from typing import Dict, Any, List
import pandas as pd
from app.pipelines.base import BasePipeline, PipelineResult, TransformationLogItem, QuarantinedRecordItem


EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")


class DataValidation(BasePipeline):
    """
    Validates dataset integrity against configured business rules:
    - Checks required columns presence
    - Checks null constraints on mandatory columns
    - Validates numeric range constraints (min, max)
    - Validates email formats using regex
    - Validates unique identifier constraints
    - Isolates non-compliant records to quarantine.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-validation",
            module_name="validation",
            pipeline_name="Data Validation"
        )

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        required_columns = config.get("required_columns", [])
        not_null_columns = config.get("not_null_columns", [])
        range_constraints = config.get("range_constraints", {})  # e.g., {"age": {"min": 0, "max": 120}}
        email_columns = config.get("email_columns", [])
        unique_columns = config.get("unique_columns", [])
        quarantine_invalid = config.get("quarantine_invalid", True)

        df_out = df.copy()
        detected_count = 0
        removed_count = 0
        quarantined_records: List[QuarantinedRecordItem] = []
        transformation_logs: List[TransformationLogItem] = []
        validation_errors_by_column: Dict[str, int] = {}
        logs_truncated = False

        # 1. Missing Required Columns Check (dataset-level constraint)
        missing_required = [c for c in required_columns if c not in df_out.columns]
        if missing_required:
            error_msg = f"Dataset validation failed: missing required column(s): {', '.join(missing_required)}"
            return PipelineResult(
                df=df_out,
                detected_count=len(missing_required),
                execution_status="failed",
                error_message=error_msg,
                execution_details={"missing_required_columns": missing_required}
            )

        # Track invalid row indices
        rows_to_quarantine = set()
        quarantine_reasons = {}

        def add_row_violation(idx: int, reason: str, col_name: str):
            nonlocal detected_count
            detected_count += 1
            rows_to_quarantine.add(idx)
            validation_errors_by_column[col_name] = validation_errors_by_column.get(col_name, 0) + 1
            if idx in quarantine_reasons:
                quarantine_reasons[idx] += f"; {reason}"
            else:
                quarantine_reasons[idx] = reason

        # 2. Check NOT NULL constraints
        for col in not_null_columns:
            if col in df_out.columns:
                null_mask = df_out[col].isna() | (df_out[col].astype(str).str.strip().str.lower().isin(["", "null", "none", "nan"]))
                for idx in df_out.index[null_mask]:
                    add_row_violation(idx, f"Null constraint violation on required column '{col}'", col)

        # 3. Numeric Range Validation
        for col, constraints in range_constraints.items():
            if col in df_out.columns:
                min_val = constraints.get("min")
                max_val = constraints.get("max")
                for idx, val in df_out[col].items():
                    if pd.notna(val):
                        try:
                            num = float(val)
                            if min_val is not None and num < min_val:
                                add_row_violation(idx, f"Value {num} below minimum threshold {min_val} in '{col}'", col)
                            if max_val is not None and num > max_val:
                                add_row_violation(idx, f"Value {num} exceeds maximum threshold {max_val} in '{col}'", col)
                        except (ValueError, TypeError):
                            add_row_violation(idx, f"Non-numeric value '{val}' in ranged column '{col}'", col)

        # 4. Email Format Validation
        for col in email_columns:
            if col in df_out.columns:
                for idx, val in df_out[col].items():
                    if pd.notna(val) and str(val).strip():
                        val_str = str(val).strip()
                        if not EMAIL_REGEX.match(val_str):
                            add_row_violation(idx, f"Invalid email format '{val_str}' in '{col}'", col)

        # 5. Unique Column Constraints
        for col in unique_columns:
            if col in df_out.columns:
                dup_mask = df_out[col].duplicated(keep="first") & df_out[col].notna()
                for idx in df_out.index[dup_mask]:
                    add_row_violation(idx, f"Unique constraint violation: duplicate value '{df_out.at[idx, col]}' in '{col}'", col)

        # Quarantine non-compliant rows
        if rows_to_quarantine and quarantine_invalid:
            for idx in sorted(rows_to_quarantine):
                row_dict = {str(k): (None if pd.isna(v) else v) for k, v in df_out.loc[idx].to_dict().items()}
                reason = quarantine_reasons.get(idx, "Validation constraint violation")

                quarantined_records.append(
                    QuarantinedRecordItem(
                        original_record=row_dict,
                        quarantine_reason=reason
                    )
                )

                if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                    transformation_logs.append(
                        TransformationLogItem(
                            column_name="ROW",
                            row_identifier=f"Row {idx + 1}",
                            original_value=str(row_dict),
                            corrected_value="Quarantined",
                            transformation_reason=reason
                        )
                    )
                else:
                    logs_truncated = True

            removed_count = len(rows_to_quarantine)
            df_out = df_out.drop(index=list(rows_to_quarantine)).reset_index(drop=True)

        execution_details = {
            "validation_violations_detected": detected_count,
            "records_quarantined": len(quarantined_records),
            "errors_by_column": validation_errors_by_column,
            "rules_checked": {
                "required_columns": required_columns,
                "not_null_columns": not_null_columns,
                "range_constraints": range_constraints,
                "email_columns": email_columns,
                "unique_columns": unique_columns,
            },
            "logs_truncated": logs_truncated,
        }

        return PipelineResult(
            df=df_out,
            detected_count=detected_count,
            modified_count=0,
            removed_count=removed_count,
            flagged_count=detected_count,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=transformation_logs,
            quarantined_records=quarantined_records,
            logs_truncated=logs_truncated,
        )
