import re
from typing import Dict, Any, List
import pandas as pd
from app.pipelines.base import BasePipeline, PipelineResult, TransformationLogItem


class DataTypeValidator(BasePipeline):
    """
    Identifies incorrect data types, detects invalid numeric values,
    parses valid date columns, and records conversion telemetry.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-data-types",
            module_name="data_types",
            pipeline_name="Data Type Validator"
        )

    def _try_convert_numeric(self, val: Any) -> tuple[bool, Any]:
        """Attempts to convert value to integer or float."""
        if pd.isna(val):
            return True, val
        if isinstance(val, (int, float)):
            return True, val

        val_str = str(val).strip().replace(",", "")
        # Check integer
        if re.match(r"^-?\d+$", val_str):
            try:
                return True, int(val_str)
            except Exception:
                pass

        # Check float
        if re.match(r"^-?\d+\.\d+$", val_str):
            try:
                return True, float(val_str)
            except Exception:
                pass

        return False, val

    def _try_convert_date(self, val: Any, formats: List[str]) -> tuple[bool, Any]:
        """Attempts to parse string into ISO YYYY-MM-DD date."""
        if pd.isna(val):
            return True, val
        val_str = str(val).strip()

        # If already matching YYYY-MM-DD
        if re.match(r"^\d{4}-\d{2}-\d{2}$", val_str):
            return True, val_str

        # Try pandas to_datetime
        try:
            dt = pd.to_datetime(val_str, errors="raise")
            return True, dt.strftime("%Y-%m-%d")
        except Exception:
            pass

        return False, val

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        date_formats = config.get("date_formats", ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"])
        explicit_types = config.get("column_types", {})  # e.g., {"age": "int", "dob": "date"}

        df_out = df.copy()
        transformation_logs: List[TransformationLogItem] = []
        detected_count = 0  # Invalid/mismatched values detected
        modified_count = 0  # Successfully coerced values
        logs_truncated = False
        conversions_summary = {}

        for col in df_out.columns:
            df_out[col] = df_out[col].astype(object)
            target_type = explicit_types.get(col, None)

            # Heuristic detection if not specified
            if not target_type and df_out[col].dtype == object:
                sample_series = df_out[col].dropna().astype(str).str.strip()
                if not sample_series.empty:
                    # Check if mostly numeric
                    num_matches = sum(1 for v in sample_series[:50] if re.match(r"^-?\d+(\.\d+)?$", v))
                    if num_matches / min(len(sample_series), 50) >= 0.7:
                        target_type = "numeric"
                    # Check if date-like (e.g. contains dashes/slashes and digits)
                    elif any(k in col.lower() for k in ("date", "dob", "created", "timestamp", "time")):
                        target_type = "date"

            if not target_type:
                continue

            col_conversions = {"successful": 0, "failed": 0, "target_type": target_type}

            for idx, val in df_out[col].items():
                if pd.isna(val):
                    continue

                if target_type in ("numeric", "int", "float"):
                    success, new_val = self._try_convert_numeric(val)
                    if success and new_val != val:
                        df_out.at[idx, col] = new_val
                        modified_count += 1
                        col_conversions["successful"] += 1
                        if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                            transformation_logs.append(
                                TransformationLogItem(
                                    column_name=col,
                                    row_identifier=f"Row {idx + 1}",
                                    original_value=str(val),
                                    corrected_value=str(new_val),
                                    transformation_reason="Numeric type conversion"
                                )
                            )
                        else:
                            logs_truncated = True
                    elif not success:
                        detected_count += 1
                        col_conversions["failed"] += 1

                elif target_type in ("date", "datetime"):
                    success, new_val = self._try_convert_date(val, date_formats)
                    if success and new_val != val:
                        df_out.at[idx, col] = new_val
                        modified_count += 1
                        col_conversions["successful"] += 1
                        if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                            transformation_logs.append(
                                TransformationLogItem(
                                    column_name=col,
                                    row_identifier=f"Row {idx + 1}",
                                    original_value=str(val),
                                    corrected_value=str(new_val),
                                    transformation_reason="Date format normalization to YYYY-MM-DD"
                                )
                            )
                        else:
                            logs_truncated = True
                    elif not success:
                        detected_count += 1
                        col_conversions["failed"] += 1

            if col_conversions["successful"] > 0 or col_conversions["failed"] > 0:
                conversions_summary[col] = col_conversions

        execution_details = {
            "invalid_values_detected": detected_count,
            "values_converted": modified_count,
            "conversions_summary": conversions_summary,
            "logs_truncated": logs_truncated,
        }

        return PipelineResult(
            df=df_out,
            detected_count=detected_count,
            modified_count=modified_count,
            removed_count=0,
            flagged_count=detected_count,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=transformation_logs,
            logs_truncated=logs_truncated,
        )
