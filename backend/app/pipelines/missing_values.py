from typing import Dict, Any, List
import pandas as pd
import numpy as np
from app.pipelines.base import BasePipeline, PipelineResult, TransformationLogItem


class MissingValueHandler(BasePipeline):
    """
    Detects missing values column-wise.
    Supports mean, median, mode imputation, constant replacement, or dropping rows.
    Captures transformation audit logs for every imputed cell.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-missing-val",
            module_name="missing_values",
            pipeline_name="Missing Value Handler"
        )

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        numeric_imputation = config.get("numeric_imputation", "median")  # mean, median, constant, none
        categorical_imputation = config.get("categorical_imputation", "mode")  # mode, constant, none
        numeric_constant = config.get("numeric_constant", 0)
        categorical_constant = config.get("categorical_constant", "Unknown")
        drop_threshold_pct = config.get("drop_threshold_pct", None)  # e.g., 0.5 to drop rows with >50% nulls
        explicit_drop_columns = config.get("drop_na_columns", [])  # Drop row if NA in these cols

        df_out = df.copy()
        transformation_logs: List[TransformationLogItem] = []
        detected_count = 0
        modified_count = 0
        removed_count = 0
        column_missing_counts = {}
        logs_truncated = False

        # First, standardize null representations (empty strings, "none", "nan", "null")
        for col in df_out.columns:
            if df_out[col].dtype == object:
                # Replace string null indicators
                mask_str_null = df_out[col].astype(str).str.strip().str.lower().isin(["null", "none", "nan", "n/a", ""])
                df_out.loc[mask_str_null, col] = np.nan

        # Count missing per column
        for col in df_out.columns:
            null_count = int(df_out[col].isna().sum())
            column_missing_counts[col] = null_count
            detected_count += null_count

        # Optional: Row dropping when configured
        if explicit_drop_columns:
            valid_drop_cols = [c for c in explicit_drop_columns if c in df_out.columns]
            if valid_drop_cols:
                before_rows = len(df_out)
                df_out = df_out.dropna(subset=valid_drop_cols).reset_index(drop=True)
                removed_count += before_rows - len(df_out)

        if drop_threshold_pct is not None and 0 < drop_threshold_pct <= 1.0:
            before_rows = len(df_out)
            min_non_nulls = int(len(df_out.columns) * (1.0 - drop_threshold_pct))
            df_out = df_out.dropna(thresh=min_non_nulls).reset_index(drop=True)
            removed_count += before_rows - len(df_out)

        # Imputation
        for col in df_out.columns:
            missing_indices = df_out.index[df_out[col].isna()].tolist()
            if not missing_indices:
                continue

            fill_val = None
            reason = ""
            is_numeric = pd.api.types.is_numeric_dtype(df_out[col])

            if is_numeric:
                non_null_series = df_out[col].dropna()
                if not non_null_series.empty:
                    if numeric_imputation == "mean":
                        fill_val = round(float(non_null_series.mean()), 2)
                        reason = "Mean imputation"
                    elif numeric_imputation == "median":
                        fill_val = round(float(non_null_series.median()), 2)
                        reason = "Median imputation"
                    elif numeric_imputation == "constant":
                        fill_val = numeric_constant
                        reason = f"Constant replacement ({numeric_constant})"
                else:
                    fill_val = numeric_constant
                    reason = f"Constant replacement for all-null column ({numeric_constant})"
            else:
                non_null_series = df_out[col].dropna()
                if not non_null_series.empty and categorical_imputation == "mode":
                    mode_val = non_null_series.mode()
                    fill_val = str(mode_val.iloc[0]) if not mode_val.empty else categorical_constant
                    reason = "Mode imputation"
                elif categorical_imputation == "constant":
                    fill_val = categorical_constant
                    reason = f"Constant replacement ({categorical_constant})"
                else:
                    fill_val = categorical_constant
                    reason = f"Default categorical replacement ({categorical_constant})"

            if fill_val is not None:
                for idx in missing_indices:
                    orig_val = "NULL"
                    df_out.at[idx, col] = fill_val
                    modified_count += 1

                    if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                        transformation_logs.append(
                            TransformationLogItem(
                                column_name=col,
                                row_identifier=f"Row {idx + 1}",
                                original_value=orig_val,
                                corrected_value=str(fill_val),
                                transformation_reason=reason
                            )
                        )
                    else:
                        logs_truncated = True

        execution_details = {
            "total_missing_detected": detected_count,
            "column_missing_counts": column_missing_counts,
            "numeric_imputation_method": numeric_imputation,
            "categorical_imputation_method": categorical_imputation,
            "rows_dropped": removed_count,
            "values_imputed": modified_count,
            "logs_truncated": logs_truncated,
        }

        return PipelineResult(
            df=df_out,
            detected_count=detected_count,
            modified_count=modified_count,
            removed_count=removed_count,
            flagged_count=0,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=transformation_logs,
            logs_truncated=logs_truncated,
        )
