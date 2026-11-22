from typing import Dict, Any, List
import pandas as pd
import numpy as np
from app.pipelines.base import BasePipeline, PipelineResult


class OutlierDetector(BasePipeline):
    """
    Detects numerical outliers using Interquartile Range (IQR).
    Q1 = 25th percentile, Q3 = 75th percentile, IQR = Q3 - Q1.
    Flags unusual values without automatically deleting data.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-outliers",
            module_name="outliers",
            pipeline_name="Outlier Detector"
        )

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        iqr_multiplier = float(config.get("iqr_multiplier", 1.5))
        target_columns = config.get("columns", [])

        df_out = df.copy()
        flagged_count = 0
        outlier_column_details = {}

        # Identify numeric columns to check
        numeric_cols = []
        for c in df_out.columns:
            if target_columns and c not in target_columns:
                continue
            if pd.api.types.is_numeric_dtype(df_out[c]):
                numeric_cols.append(c)
            else:
                # Check if object series contains numeric values
                non_null = df_out[c].dropna()
                if len(non_null) >= 4:
                    coerced = pd.to_numeric(non_null, errors="coerce")
                    if (coerced.notna().sum() / len(non_null)) >= 0.7:
                        numeric_cols.append(c)

        for col in numeric_cols:
            clean_series = pd.to_numeric(df_out[col], errors="coerce").dropna()
            if len(clean_series) < 4:
                continue

            q1 = float(clean_series.quantile(0.25))
            q3 = float(clean_series.quantile(0.75))
            iqr = q3 - q1

            if iqr == 0:
                continue

            lower_bound = round(q1 - (iqr_multiplier * iqr), 4)
            upper_bound = round(q3 + (iqr_multiplier * iqr), 4)

            # Find outliers
            outlier_mask = (clean_series < lower_bound) | (clean_series > upper_bound)
            outlier_indices = clean_series.index[outlier_mask].tolist()
            col_outlier_count = len(outlier_indices)

            if col_outlier_count > 0:
                flagged_count += col_outlier_count
                sample_outliers = [
                    {"row": idx + 1, "value": float(clean_series.loc[idx])}
                    for idx in outlier_indices[:10]
                ]
                outlier_column_details[col] = {
                    "outlier_count": col_outlier_count,
                    "q1": q1,
                    "q3": q3,
                    "iqr": iqr,
                    "lower_bound": lower_bound,
                    "upper_bound": upper_bound,
                    "sample_flagged_records": sample_outliers,
                }

        execution_details = {
            "total_outliers_flagged": flagged_count,
            "detection_method": f"IQR (multiplier={iqr_multiplier})",
            "columns_analyzed": numeric_cols,
            "outlier_columns": outlier_column_details,
            "action_taken": "flagged_only (no records deleted)",
        }

        return PipelineResult(
            df=df_out,  # Outliers preserved non-destructively
            detected_count=flagged_count,
            modified_count=0,
            removed_count=0,
            flagged_count=flagged_count,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=[],
            quarantined_records=[],
            logs_truncated=False,
        )
