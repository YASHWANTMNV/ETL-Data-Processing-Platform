import csv
import io
import json
import math
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session, selectinload

from app.models.dataset import Dataset
from app.models.profiling import ColumnProfile, DatasetProfile
from app.schemas.profiling import (
    ColumnComparisonItem,
    DatasetProfileDetailResponse,
    DatasetProfileResponse,
    ProfileComparisonResponse,
)
from app.services.dataset_service import DatasetService
from app.utils.file_utils import read_dataset_into_df


LARGE_ROW_SAMPLE_THRESHOLD = 100_000
_DATE_HINT_RE = re.compile(r"[-/:]|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)", re.IGNORECASE)
_BOOL_TOKENS = {"true", "false", "yes", "no", "t", "f", "y", "n"}


def _safe_float(value: Any, decimals: int = 4) -> Optional[float]:
    if value is None:
        return None
    try:
        num = float(value)
        if not math.isfinite(num):
            return None
        return round(num, decimals)
    except (TypeError, ValueError):
        return None


def _safe_str(value: Any, max_len: int = 250) -> Optional[str]:
    if value is None:
        return None
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    text = str(value)
    if len(text) > max_len:
        return text[: max_len - 3] + "..."
    return text


def _json_safe(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        fval = float(value)
        return None if not math.isfinite(fval) else round(fval, 4)
    if isinstance(value, (datetime, pd.Timestamp)):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    return str(value)


class ProfilingEngine:
    """Advanced Dataset & Column Data Profiling Engine (ETL Platform 2.0)."""

    def __init__(self, db: Session):
        self.db = db
        self.dataset_service = DatasetService(db)

    def _resolve_target_file(self, dataset: Dataset, profile_type: str) -> Path:
        if profile_type == "processed":
            file_path = self.dataset_service.get_processed_file_path(dataset.id)
            if not file_path or not Path(file_path).exists():
                raise FileNotFoundError(
                    f"Processed dataset file is not available for dataset '{dataset.dataset_name}'. Run ETL processing first."
                )
            return Path(file_path)

        file_path = self.dataset_service.get_raw_file_path(dataset.id)
        if not file_path or not Path(file_path).exists():
            raise FileNotFoundError(
                f"Raw dataset file is not found on disk for dataset '{dataset.dataset_name}'."
            )
        return Path(file_path)

    def _load_dataframe(self, file_path: Path) -> pd.DataFrame:
        if not file_path.exists():
            raise FileNotFoundError(f"Dataset file not found: {file_path}")
        if file_path.stat().st_size == 0:
            return pd.DataFrame()
        try:
            df = read_dataset_into_df(file_path)
            return df
        except pd.errors.EmptyDataError:
            return pd.DataFrame()

    def _infer_and_profile_column(
        self,
        series: pd.Series,
        col_name: str,
        total_rows: int,
    ) -> Dict[str, Any]:
        null_count = int(series.isna().sum())
        null_pct = round((null_count / total_rows) * 100.0, 2) if total_rows > 0 else 0.0
        non_null = series.dropna()
        non_null_count = int(len(non_null))

        # Count empty/whitespace strings on non-null object/string values
        empty_string_count = 0
        if non_null_count > 0 and (
            pd.api.types.is_object_dtype(series)
            or pd.api.types.is_string_dtype(series)
            or isinstance(series.dtype, pd.CategoricalDtype)
        ):
            str_vals = non_null.astype(str).str.strip()
            empty_mask = str_vals == ""
            empty_string_count = int(empty_mask.sum())
            populated = str_vals[~empty_mask]
        else:
            populated = non_null

        populated_count = int(len(populated))
        if populated_count == 0:
            return {
                "column_name": col_name,
                "inferred_type": "empty",
                "null_count": null_count,
                "null_percentage": null_pct,
                "unique_count": 0,
                "unique_percentage": 0.0,
                "empty_string_count": empty_string_count,
                "min_value": None,
                "max_value": None,
                "mean_value": None,
                "median_value": None,
                "std_deviation": None,
                "q1_value": None,
                "q3_value": None,
                "is_constant": False,
                "additional_stats": {
                    "cardinality": "empty",
                    "populated_count": 0,
                    "is_candidate_key": False,
                    "sample_values": [],
                },
            }

        unique_count = int(populated.nunique(dropna=True))
        unique_pct = round((unique_count / populated_count) * 100.0, 2)
        unique_total_pct = round((unique_count / total_rows) * 100.0, 2) if total_rows > 0 else 0.0
        is_constant = bool(unique_count == 1)

        inferred_type = "string"
        min_value: Optional[str] = None
        max_value: Optional[str] = None
        mean_value: Optional[float] = None
        median_value: Optional[float] = None
        std_deviation: Optional[float] = None
        q1_value: Optional[float] = None
        q3_value: Optional[float] = None

        additional_stats: Dict[str, Any] = {
            "populated_count": populated_count,
            "unique_vs_total_rows_percentage": unique_total_pct,
            "sample_values": [_safe_str(v, 80) for v in populated.head(5).tolist()],
        }

        numeric_series: Optional[pd.Series] = None
        datetime_series: Optional[pd.Series] = None
        invalid_type_count = 0
        invalid_samples: List[str] = []

        # 1. Native dtype detection
        if pd.api.types.is_bool_dtype(series):
            inferred_type = "boolean"
        elif pd.api.types.is_integer_dtype(series):
            inferred_type = "integer"
            numeric_series = pd.to_numeric(populated, errors="coerce")
        elif pd.api.types.is_float_dtype(series):
            numeric_series = pd.to_numeric(populated, errors="coerce")
            finite_vals = numeric_series.dropna()
            finite_vals = finite_vals[np.isfinite(finite_vals)]
            if len(finite_vals) > 0 and bool((np.floor(finite_vals) == finite_vals).all()):
                inferred_type = "integer"
            else:
                inferred_type = "float"
        elif pd.api.types.is_datetime64_any_dtype(series):
            inferred_type = "datetime"
            datetime_series = pd.to_datetime(populated, errors="coerce")
        else:
            # Object/string dtype heuristics
            str_pop = populated.astype(str).str.strip()
            lower_tokens = set(str_pop.str.lower().unique())
            if lower_tokens and lower_tokens.issubset(_BOOL_TOKENS):
                inferred_type = "boolean"
            else:
                # Try numeric parse
                parsed_num = pd.to_numeric(str_pop, errors="coerce")
                num_valid_ratio = float(parsed_num.notna().mean()) if len(str_pop) > 0 else 0.0
                if num_valid_ratio >= 0.80:
                    finite_vals = parsed_num.dropna()
                    finite_vals = finite_vals[np.isfinite(finite_vals)]
                    has_decimal = bool(str_pop.str.contains(r"\.", regex=True).any())
                    if (
                        len(finite_vals) > 0
                        and not has_decimal
                        and bool((np.floor(finite_vals) == finite_vals).all())
                    ):
                        inferred_type = "integer"
                    else:
                        inferred_type = "float"
                    numeric_series = parsed_num
                    if num_valid_ratio < 1.0:
                        bad_mask = parsed_num.isna()
                        invalid_type_count = int(bad_mask.sum())
                        invalid_samples = [_safe_str(v, 80) for v in str_pop[bad_mask].head(5).tolist()]
                else:
                    # Try datetime parse only if date-like separators/tokens appear
                    sample_head = str_pop.head(25)
                    looks_like_date = bool(sample_head.str.contains(_DATE_HINT_RE).mean() >= 0.50)
                    looks_like_date = looks_like_date and bool((sample_head.str.len() >= 6).mean() >= 0.50)
                    if looks_like_date:
                        parsed_dt = pd.to_datetime(str_pop, errors="coerce", format="mixed")
                        dt_valid_ratio = float(parsed_dt.notna().mean())
                        if dt_valid_ratio >= 0.80:
                            inferred_type = "datetime"
                            datetime_series = parsed_dt
                            if dt_valid_ratio < 1.0:
                                bad_mask = parsed_dt.isna()
                                invalid_type_count = int(bad_mask.sum())
                                invalid_samples = [_safe_str(v, 80) for v in str_pop[bad_mask].head(5).tolist()]
                        else:
                            inferred_type = self._classify_text_type(unique_count, populated_count)
                    else:
                        inferred_type = self._classify_text_type(unique_count, populated_count)

        # 2. Compute applicable statistics per inferred type
        if inferred_type in ("integer", "float") and numeric_series is not None:
            clean_num = numeric_series.dropna()
            clean_num = clean_num[np.isfinite(clean_num)]
            if len(clean_num) > 0:
                if inferred_type == "integer":
                    min_value = _safe_str(int(round(float(clean_num.min()))))
                    max_value = _safe_str(int(round(float(clean_num.max()))))
                else:
                    min_value = _safe_str(_safe_float(clean_num.min()))
                    max_value = _safe_str(_safe_float(clean_num.max()))
                mean_value = _safe_float(clean_num.mean())
                median_value = _safe_float(clean_num.median())
                std_deviation = _safe_float(clean_num.std(ddof=1)) if len(clean_num) > 1 else 0.0
                q1_value = _safe_float(clean_num.quantile(0.25))
                q3_value = _safe_float(clean_num.quantile(0.75))
                if q1_value is not None and q3_value is not None:
                    additional_stats["iqr"] = round(q3_value - q1_value, 4)

                # Histogram (up to 10 bins)
                additional_stats["histogram"] = self._build_histogram(clean_num)

        elif inferred_type == "datetime" and datetime_series is not None:
            clean_dt = datetime_series.dropna()
            if len(clean_dt) > 0:
                dt_min = clean_dt.min()
                dt_max = clean_dt.max()
                min_value = dt_min.isoformat()
                max_value = dt_max.isoformat()
                additional_stats["date_range_days"] = int((dt_max - dt_min).days)
                vc = clean_dt.dt.strftime("%Y-%m-%d").value_counts().head(10)
                additional_stats["top_values"] = [
                    {
                        "value": str(idx),
                        "count": int(cnt),
                        "percentage": round((int(cnt) / populated_count) * 100.0, 2),
                    }
                    for idx, cnt in vc.items()
                ]

        else:
            # string, categorical, boolean
            str_pop = populated.astype(str).str.strip()
            if len(str_pop) > 0:
                min_value = _safe_str(str_pop.min())
                max_value = _safe_str(str_pop.max())
                if inferred_type in ("string", "categorical"):
                    lengths = str_pop.str.len()
                    additional_stats["min_length"] = int(lengths.min())
                    additional_stats["max_length"] = int(lengths.max())
                    additional_stats["avg_length"] = round(float(lengths.mean()), 2)
                    raw_str = non_null.astype(str)
                    ws_count = int((raw_str != raw_str.str.strip()).sum())
                    if ws_count > 0:
                        additional_stats["leading_trailing_whitespace_count"] = ws_count

                vc = str_pop.value_counts().head(10)
                additional_stats["top_values"] = [
                    {
                        "value": _safe_str(idx, 120),
                        "count": int(cnt),
                        "percentage": round((int(cnt) / populated_count) * 100.0, 2),
                    }
                    for idx, cnt in vc.items()
                ]

                # Mixed pattern diagnostic on text columns
                if inferred_type in ("string", "categorical") and len(str_pop) >= 3:
                    num_probe = pd.to_numeric(str_pop, errors="coerce")
                    partial_num_cnt = int(num_probe.notna().sum())
                    if 0 < partial_num_cnt < len(str_pop):
                        additional_stats["mixed_type_warning"] = (
                            f"Contains {partial_num_cnt} numeric-like values mixed with text values"
                        )

        if invalid_type_count > 0:
            additional_stats["invalid_pattern_count"] = invalid_type_count
            additional_stats["invalid_pattern_samples"] = invalid_samples
            additional_stats["mixed_type_warning"] = (
                f"{invalid_type_count} value(s) do not match inferred {inferred_type} format"
            )

        # Cardinality classification & candidate PK hint
        is_candidate_key = bool(
            total_rows > 0
            and inferred_type in ("integer", "string", "categorical")
            and null_count == 0
            and empty_string_count == 0
            and unique_count == total_rows
        )
        if is_constant:
            cardinality = "constant"
        elif is_candidate_key:
            cardinality = "unique"
        elif unique_count <= 10 or (unique_count / populated_count) <= 0.05:
            cardinality = "low"
        elif (unique_count / populated_count) < 0.70:
            cardinality = "medium"
        else:
            cardinality = "high"

        additional_stats["cardinality"] = cardinality
        additional_stats["is_candidate_key"] = is_candidate_key

        return {
            "column_name": str(col_name),
            "inferred_type": inferred_type,
            "null_count": null_count,
            "null_percentage": null_pct,
            "unique_count": unique_count,
            "unique_percentage": unique_pct,
            "empty_string_count": empty_string_count,
            "min_value": min_value,
            "max_value": max_value,
            "mean_value": mean_value,
            "median_value": median_value,
            "std_deviation": std_deviation,
            "q1_value": q1_value,
            "q3_value": q3_value,
            "is_constant": is_constant,
            "additional_stats": _json_safe(additional_stats),
        }

    @staticmethod
    def _classify_text_type(unique_count: int, populated_count: int) -> str:
        if populated_count >= 10 and unique_count <= 25 and (unique_count / populated_count) <= 0.30:
            return "categorical"
        if 3 <= populated_count < 10 and unique_count <= 4 and (unique_count / populated_count) <= 0.50:
            return "categorical"
        return "string"

    @staticmethod
    def _build_histogram(clean_num: pd.Series, bins: int = 8) -> List[Dict[str, Any]]:
        if len(clean_num) == 0:
            return []
        vmin = float(clean_num.min())
        vmax = float(clean_num.max())
        if vmin == vmax:
            return [{"range": f"{round(vmin, 2)}", "start": round(vmin, 4), "end": round(vmax, 4), "count": int(len(clean_num))}]
        bin_count = min(bins, max(2, int(clean_num.nunique())))
        counts, edges = np.histogram(clean_num.to_numpy(dtype=float), bins=bin_count)
        histogram = []
        for idx, count in enumerate(counts):
            start = round(float(edges[idx]), 2)
            end = round(float(edges[idx + 1]), 2)
            histogram.append(
                {
                    "range": f"{start} - {end}",
                    "start": start,
                    "end": end,
                    "count": int(count),
                }
            )
        return histogram

    def _suggest_composite_keys(
        self,
        df: pd.DataFrame,
        col_profiles: List[Dict[str, Any]],
        single_keys: List[str],
    ) -> List[List[str]]:
        if single_keys or len(df) == 0 or df.shape[1] < 2 or df.shape[1] > 40:
            return []
        # Focus on non-null, non-constant candidate columns (max 8 columns to keep pairs <= 28)
        candidates = [
            cp["column_name"]
            for cp in sorted(col_profiles, key=lambda x: x["unique_count"], reverse=True)
            if cp["null_count"] == 0
            and cp["empty_string_count"] == 0
            and not cp["is_constant"]
            and cp["unique_count"] > 1
        ][:8]

        total_rows = len(df)
        suggestions: List[List[str]] = []
        for i in range(len(candidates)):
            for j in range(i + 1, len(candidates)):
                c1, c2 = candidates[i], candidates[j]
                unique_pairs = len(df[[c1, c2]].drop_duplicates())
                if unique_pairs == total_rows:
                    suggestions.append([c1, c2])
                    if len(suggestions) >= 3:
                        return suggestions
        return suggestions

    def generate_profile(
        self,
        dataset_id: str,
        profile_type: str = "raw",
        run_id: Optional[str] = None,
    ) -> DatasetProfileDetailResponse:
        dataset = self.dataset_service.get_dataset(dataset_id)
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        file_path = self._resolve_target_file(dataset, profile_type)
        file_size = int(file_path.stat().st_size)
        df = self._load_dataframe(file_path)

        total_rows = int(len(df))
        total_columns = int(len(df.columns))
        sampled = False
        sampling_methodology: Optional[str] = None

        if total_rows > LARGE_ROW_SAMPLE_THRESHOLD:
            sampled = True
            sampling_methodology = (
                f"Deterministic random sample of {LARGE_ROW_SAMPLE_THRESHOLD:,} rows (seed=42) "
                f"used for deep value distribution scans; full row/null counts computed across all {total_rows:,} rows."
            )
            analysis_df = df.sample(n=LARGE_ROW_SAMPLE_THRESHOLD, random_state=42)
            analysis_rows = LARGE_ROW_SAMPLE_THRESHOLD
        else:
            analysis_df = df
            analysis_rows = total_rows

        total_nulls = int(df.isna().sum().sum()) if total_rows > 0 and total_columns > 0 else 0
        total_cells = total_rows * total_columns
        missing_pct = round((total_nulls / total_cells) * 100.0, 2) if total_cells > 0 else 0.0
        duplicate_rows = int(df.duplicated().sum()) if total_rows > 0 and total_columns > 0 else 0

        col_dicts: List[Dict[str, Any]] = []
        for col in df.columns:
            col_dict = self._infer_and_profile_column(analysis_df[col], str(col), analysis_rows)
            if sampled and total_rows > 0:
                # Replace null_count with exact full-dataset null_count for accuracy
                exact_nulls = int(df[col].isna().sum())
                col_dict["null_count"] = exact_nulls
                col_dict["null_percentage"] = round((exact_nulls / total_rows) * 100.0, 2)
            col_dicts.append(col_dict)

        empty_columns = [c["column_name"] for c in col_dicts if c["inferred_type"] == "empty"]
        constant_columns = [c["column_name"] for c in col_dicts if c["is_constant"]]
        datatype_breakdown: Dict[str, int] = {}
        for c in col_dicts:
            t = c["inferred_type"]
            datatype_breakdown[t] = datatype_breakdown.get(t, 0) + 1

        candidate_primary_keys = [
            c["column_name"]
            for c in col_dicts
            if c.get("additional_stats", {}).get("is_candidate_key")
        ]
        composite_key_suggestions = self._suggest_composite_keys(
            analysis_df, col_dicts, candidate_primary_keys
        )

        high_null_columns = sorted(
            [
                {"column_name": c["column_name"], "null_percentage": c["null_percentage"]}
                for c in col_dicts
                if c["null_percentage"] >= 20.0
            ],
            key=lambda x: x["null_percentage"],
            reverse=True,
        )[:20]

        profile_id = str(uuid.uuid4())
        summary_payload = _json_safe(
            {
                "completeness_percentage": round(100.0 - missing_pct, 2),
                "duplicate_percentage": round((duplicate_rows / total_rows) * 100.0, 2) if total_rows > 0 else 0.0,
                "datatype_breakdown": datatype_breakdown,
                "empty_columns": empty_columns,
                "constant_columns": constant_columns,
                "high_null_columns": high_null_columns,
                "candidate_primary_keys": candidate_primary_keys,
                "composite_key_suggestions": composite_key_suggestions,
                "memory_usage_bytes": int(df.memory_usage(deep=False).sum()) if total_columns > 0 else 0,
            }
        )

        profile_record = DatasetProfile(
            profile_id=profile_id,
            dataset_id=dataset_id,
            run_id=run_id,
            profile_type=profile_type,
            source_file_size=file_size,
            total_rows=total_rows,
            total_columns=total_columns,
            total_nulls=total_nulls,
            missing_percentage=missing_pct,
            duplicate_rows=duplicate_rows,
            empty_columns_count=len(empty_columns),
            constant_columns_count=len(constant_columns),
            sampled=sampled,
            sampling_methodology=sampling_methodology,
            profile_summary=summary_payload,
            created_at=datetime.utcnow(),
        )

        self.db.add(profile_record)
        self.db.flush()

        col_models: List[ColumnProfile] = []
        for c in col_dicts:
            col_models.append(
                ColumnProfile(
                    id=str(uuid.uuid4()),
                    profile_id=profile_id,
                    **c,
                )
            )
        if col_models:
            self.db.add_all(col_models)

        self.db.commit()
        self.db.refresh(profile_record)
        return self.get_profile_detail(profile_id)

    def list_dataset_profiles(
        self,
        dataset_id: str,
        profile_type: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[DatasetProfile], int]:
        dataset = self.dataset_service.get_dataset(dataset_id)
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        query = self.db.query(DatasetProfile).filter(DatasetProfile.dataset_id == dataset_id)
        if profile_type:
            query = query.filter(DatasetProfile.profile_type == profile_type)
        total = query.count()
        items = (
            query.order_by(DatasetProfile.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )
        return items, total

    def get_profile_detail(self, profile_id: str) -> DatasetProfileDetailResponse:
        profile = (
            self.db.query(DatasetProfile)
            .options(selectinload(DatasetProfile.column_profiles))
            .filter(DatasetProfile.profile_id == profile_id)
            .first()
        )
        if not profile:
            raise ValueError(f"Profile '{profile_id}' not found.")
        return DatasetProfileDetailResponse.model_validate(profile)

    def get_profile_columns(
        self,
        profile_id: str,
        inferred_type: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[ColumnProfile]:
        profile = (
            self.db.query(DatasetProfile)
            .filter(DatasetProfile.profile_id == profile_id)
            .first()
        )
        if not profile:
            raise ValueError(f"Profile '{profile_id}' not found.")

        query = self.db.query(ColumnProfile).filter(ColumnProfile.profile_id == profile_id)
        if inferred_type:
            query = query.filter(ColumnProfile.inferred_type == inferred_type)
        if search:
            query = query.filter(ColumnProfile.column_name.ilike(f"%{search.strip()}%"))
        return query.order_by(ColumnProfile.column_name.asc()).all()

    def compare_profiles(
        self,
        baseline_profile_id: str,
        comparison_profile_id: str,
    ) -> ProfileComparisonResponse:
        baseline = self.get_profile_detail(baseline_profile_id)
        comparison = self.get_profile_detail(comparison_profile_id)

        warnings: List[str] = []
        if baseline.dataset_id != comparison.dataset_id:
            warnings.append(
                "Profiles belong to different datasets; schema and row metrics may not share a common source."
            )

        base_cols = {c.column_name: c for c in baseline.column_profiles}
        comp_cols = {c.column_name: c for c in comparison.column_profiles}
        overlap = set(base_cols.keys()) & set(comp_cols.keys())

        comparable = True
        if len(base_cols) > 0 and len(comp_cols) > 0 and len(overlap) == 0:
            comparable = False
            warnings.append("Zero overlapping columns found between the selected profiles.")

        base_comp_pct = round(100.0 - baseline.missing_percentage, 2)
        comp_comp_pct = round(100.0 - comparison.missing_percentage, 2)

        dataset_deltas = {
            "rows_delta": comparison.total_rows - baseline.total_rows,
            "columns_delta": comparison.total_columns - baseline.total_columns,
            "nulls_delta": comparison.total_nulls - baseline.total_nulls,
            "missing_percentage_delta": round(comparison.missing_percentage - baseline.missing_percentage, 2),
            "completeness_delta": round(comp_comp_pct - base_comp_pct, 2),
            "duplicate_rows_delta": comparison.duplicate_rows - baseline.duplicate_rows,
            "empty_columns_delta": comparison.empty_columns_count - baseline.empty_columns_count,
            "constant_columns_delta": comparison.constant_columns_count - baseline.constant_columns_count,
            "shared_columns_count": len(overlap),
            "added_columns": sorted(set(comp_cols.keys()) - set(base_cols.keys())),
            "removed_columns": sorted(set(base_cols.keys()) - set(comp_cols.keys())),
        }

        ordered_names = list(base_cols.keys()) + [c for c in comp_cols.keys() if c not in base_cols]
        col_comparisons: List[ColumnComparisonItem] = []
        for col_name in ordered_names:
            b = base_cols.get(col_name)
            c = comp_cols.get(col_name)
            if b and c:
                status = "matched" if b.inferred_type == c.inferred_type else "type_changed"
                col_comparisons.append(
                    ColumnComparisonItem(
                        column_name=col_name,
                        status=status,
                        baseline_type=b.inferred_type,
                        comparison_type=c.inferred_type,
                        baseline_null_pct=b.null_percentage,
                        comparison_null_pct=c.null_percentage,
                        null_pct_delta=round(c.null_percentage - b.null_percentage, 2),
                        baseline_unique_count=b.unique_count,
                        comparison_unique_count=c.unique_count,
                        unique_count_delta=c.unique_count - b.unique_count,
                        baseline_mean=b.mean_value,
                        comparison_mean=c.mean_value,
                    )
                )
            elif b and not c:
                col_comparisons.append(
                    ColumnComparisonItem(
                        column_name=col_name,
                        status="removed",
                        baseline_type=b.inferred_type,
                        baseline_null_pct=b.null_percentage,
                        baseline_unique_count=b.unique_count,
                        baseline_mean=b.mean_value,
                    )
                )
            elif c and not b:
                col_comparisons.append(
                    ColumnComparisonItem(
                        column_name=col_name,
                        status="added",
                        comparison_type=c.inferred_type,
                        comparison_null_pct=c.null_percentage,
                        comparison_unique_count=c.unique_count,
                        comparison_mean=c.mean_value,
                    )
                )

        return ProfileComparisonResponse(
            baseline_profile=DatasetProfileResponse.model_validate(baseline),
            comparison_profile=DatasetProfileResponse.model_validate(comparison),
            comparable=comparable,
            comparability_warnings=warnings,
            dataset_deltas=dataset_deltas,
            column_comparisons=col_comparisons,
        )

    def export_profile_bytes(self, profile_id: str, export_format: str = "json") -> Tuple[bytes, str, str]:
        detail = self.get_profile_detail(profile_id)
        if export_format == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(
                [
                    "column_name",
                    "inferred_type",
                    "null_count",
                    "null_percentage",
                    "unique_count",
                    "unique_percentage",
                    "empty_string_count",
                    "min_value",
                    "max_value",
                    "mean_value",
                    "median_value",
                    "std_deviation",
                    "q1_value",
                    "q3_value",
                    "is_constant",
                    "cardinality",
                ]
            )
            for col in detail.column_profiles:
                cardinality = (col.additional_stats or {}).get("cardinality", "")
                writer.writerow(
                    [
                        col.column_name,
                        col.inferred_type,
                        col.null_count,
                        col.null_percentage,
                        col.unique_count,
                        col.unique_percentage,
                        col.empty_string_count,
                        col.min_value,
                        col.max_value,
                        col.mean_value,
                        col.median_value,
                        col.std_deviation,
                        col.q1_value,
                        col.q3_value,
                        col.is_constant,
                        cardinality,
                    ]
                )
            return output.getvalue().encode("utf-8"), "text/csv", f"profile_{profile_id}.csv"

        payload = detail.model_dump(mode="json")
        return (
            json.dumps(payload, indent=2, default=str).encode("utf-8"),
            "application/json",
            f"profile_{profile_id}.json",
        )
