from typing import Dict, Any, List
import pandas as pd
from app.pipelines.base import BasePipeline, PipelineResult, TransformationLogItem


class DataStandardization(BasePipeline):
    """
    Standardizes raw text representations:
    - Trims unnecessary leading/trailing whitespace
    - Normalizes configured categorical values (e.g., m -> Male)
    - Standardizes text casing (lowercase, uppercase, title case)
    - Records every modification in transformation_logs.
    """

    def __init__(self):
        super().__init__(
            pipeline_id="pipe-standardize",
            module_name="standardization",
            pipeline_name="Data Standardization"
        )

    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        config = config or {}
        trim_strings = config.get("trim_strings", True)
        case_transform = config.get("case_transformation", None)  # "lower", "upper", "title", None
        case_columns = config.get("case_columns", [])  # If empty, applies to all string cols if case_transform set
        category_mappings = config.get("category_mappings", {})  # e.g., {"gender": {"m": "Male", "f": "Female"}}

        df_out = df.copy()
        transformation_logs: List[TransformationLogItem] = []
        modified_count = 0
        detected_count = 0
        logs_truncated = False
        affected_columns = set()

        # 1. Whitespace Trimming
        if trim_strings:
            for col in df_out.columns:
                if df_out[col].dtype == object or pd.api.types.is_string_dtype(df_out[col]):
                    for idx, val in df_out[col].items():
                        if isinstance(val, str):
                            trimmed = val.strip()
                            if trimmed != val:
                                detected_count += 1
                                modified_count += 1
                                df_out.at[idx, col] = trimmed
                                affected_columns.add(col)
                                if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                                    transformation_logs.append(
                                        TransformationLogItem(
                                            column_name=col,
                                            row_identifier=f"Row {idx + 1}",
                                            original_value=repr(val),
                                            corrected_value=repr(trimmed),
                                            transformation_reason="Whitespace trimming"
                                        )
                                    )
                                else:
                                    logs_truncated = True

        # 2. Categorical Value Normalization
        for col, mapping in category_mappings.items():
            if col in df_out.columns:
                # normalize mapping keys for case-insensitive lookup
                clean_mapping = {str(k).strip().lower(): v for k, v in mapping.items()}
                for idx, val in df_out[col].items():
                    if pd.isna(val):
                        continue
                    val_str = str(val).strip().lower()
                    if val_str in clean_mapping:
                        new_val = clean_mapping[val_str]
                        if str(val) != str(new_val):
                            detected_count += 1
                            modified_count += 1
                            df_out.at[idx, col] = new_val
                            affected_columns.add(col)
                            if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                                transformation_logs.append(
                                    TransformationLogItem(
                                        column_name=col,
                                        row_identifier=f"Row {idx + 1}",
                                        original_value=str(val),
                                        corrected_value=str(new_val),
                                        transformation_reason="Category standardization"
                                    )
                                )
                            else:
                                logs_truncated = True

        # 3. Casing Transformation
        if case_transform in ("lower", "upper", "title"):
            target_cols = case_columns if case_columns else [
                c for c in df_out.columns
                if df_out[c].dtype == object or pd.api.types.is_string_dtype(df_out[c])
            ]
            for col in target_cols:
                if col in df_out.columns:
                    for idx, val in df_out[col].items():
                        if isinstance(val, str) and val.strip():
                            new_val = val
                            if case_transform == "lower":
                                new_val = val.lower()
                            elif case_transform == "upper":
                                new_val = val.upper()
                            elif case_transform == "title":
                                new_val = val.title()

                            if new_val != val:
                                detected_count += 1
                                modified_count += 1
                                df_out.at[idx, col] = new_val
                                affected_columns.add(col)
                                if len(transformation_logs) < self.MAX_LOGS_PER_PIPELINE:
                                    transformation_logs.append(
                                        TransformationLogItem(
                                            column_name=col,
                                            row_identifier=f"Row {idx + 1}",
                                            original_value=val,
                                            corrected_value=new_val,
                                            transformation_reason=f"Casing standardization ({case_transform})"
                                        )
                                    )
                                else:
                                    logs_truncated = True

        execution_details = {
            "values_modified": modified_count,
            "affected_columns": list(affected_columns),
            "trim_whitespace_applied": trim_strings,
            "case_transformation": case_transform,
            "category_mappings_applied": list(category_mappings.keys()),
            "logs_truncated": logs_truncated,
        }

        return PipelineResult(
            df=df_out,
            detected_count=detected_count,
            modified_count=modified_count,
            removed_count=0,
            flagged_count=0,
            execution_status="success",
            execution_details=execution_details,
            transformation_logs=transformation_logs,
            logs_truncated=logs_truncated,
        )
