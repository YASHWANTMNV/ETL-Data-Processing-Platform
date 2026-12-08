import csv
import io
import json
import math
import re
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np
import pandas as pd
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models.dataset import Dataset
from app.models.quality_rule import QualityRule
from app.models.quality_rule_result import QualityAssessment, QualityRuleResult
from app.schemas.quality_rules import (
    ExecuteQualityCheckResponse,
    QualityRuleCreate,
    QualityRuleResultResponse,
    QualityRuleUpdate,
)
from app.services.dataset_service import DatasetService
from app.services.profiling_engine import _json_safe, _safe_str
from app.services.quality_scoring_service import QualityScoringService
from app.utils.file_utils import read_dataset_into_df

ALLOWED_RULE_TYPES: Set[str] = {
    "NOT_NULL",
    "UNIQUE",
    "RANGE",
    "REGEX",
    "DATA_TYPE",
    "MIN_LENGTH",
    "MAX_LENGTH",
    "ALLOWED_VALUES",
}

ALLOWED_SEVERITIES: Set[str] = {"CRITICAL", "WARNING", "INFO"}
ALLOWED_EXPECTED_TYPES: Set[str] = {
    "integer",
    "float",
    "numeric",
    "boolean",
    "datetime",
    "string",
}
_BOOL_TOKENS: Set[str] = {"true", "false", "yes", "no", "1", "0", "t", "f", "y", "n"}
MAX_STORED_FAILURE_SAMPLES = 50
MAX_EXPORT_FAILURES = 5000


def _canonical_token(val: Any, case_sensitive: bool = True) -> str:
    if isinstance(val, bool):
        text = "true" if val else "false"
    elif isinstance(val, (int, np.integer)):
        text = str(int(val))
    elif isinstance(val, (float, np.floating)):
        fval = float(val)
        if math.isfinite(fval) and fval.is_integer():
            text = str(int(fval))
        else:
            text = str(fval)
    else:
        text = str(val).strip()
    return text if case_sensitive else text.lower()


def _is_number_strict(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val))


class QualityRulesEngine:
    """Safe, declarative, assessment-only Data Quality Rules Engine."""

    def __init__(self, db: Session):
        self.db = db
        self.dataset_service = DatasetService(db)

    @staticmethod
    def validate_rule_definition(
        rule_type: str,
        severity: str,
        rule_config: Optional[Dict[str, Any]],
    ) -> Dict[str, Any]:
        if rule_type not in ALLOWED_RULE_TYPES:
            raise ValueError(
                f"Unsupported rule_type '{rule_type}'. Allowed types: {sorted(ALLOWED_RULE_TYPES)}"
            )
        if severity not in ALLOWED_SEVERITIES:
            raise ValueError(
                f"Unsupported severity '{severity}'. Allowed severities: {sorted(ALLOWED_SEVERITIES)}"
            )

        cfg = dict(rule_config or {})

        if rule_type == "NOT_NULL":
            return {
                "treat_whitespace_as_null": bool(cfg.get("treat_whitespace_as_null", True)),
            }

        if rule_type == "UNIQUE":
            return {
                "ignore_nulls": bool(cfg.get("ignore_nulls", True)),
            }

        if rule_type == "RANGE":
            min_v = cfg.get("min")
            max_v = cfg.get("max")
            if min_v is None and max_v is None:
                raise ValueError("RANGE rule requires at least 'min' or 'max' in rule_config.")
            if min_v is not None and not _is_number_strict(min_v):
                raise ValueError("RANGE rule 'min' must be a valid finite number.")
            if max_v is not None and not _is_number_strict(max_v):
                raise ValueError("RANGE rule 'max' must be a valid finite number.")
            if min_v is not None and max_v is not None and float(min_v) > float(max_v):
                raise ValueError("RANGE rule 'min' cannot be greater than 'max'.")
            return {
                "min": float(min_v) if min_v is not None else None,
                "max": float(max_v) if max_v is not None else None,
                "inclusive": bool(cfg.get("inclusive", True)),
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        if rule_type == "REGEX":
            pattern = cfg.get("pattern")
            if not isinstance(pattern, str) or not pattern.strip():
                raise ValueError("REGEX rule requires a non-empty string 'pattern' in rule_config.")
            if len(pattern) > 500:
                raise ValueError("REGEX pattern length must not exceed 500 characters.")
            try:
                re.compile(pattern)
            except re.error as exc:
                raise ValueError(f"Invalid regular expression pattern: {exc}") from exc
            match_mode = cfg.get("match_mode", "fullmatch")
            if match_mode not in ("fullmatch", "search"):
                raise ValueError("REGEX 'match_mode' must be 'fullmatch' or 'search'.")
            return {
                "pattern": pattern,
                "match_mode": match_mode,
                "case_sensitive": bool(cfg.get("case_sensitive", True)),
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        if rule_type == "DATA_TYPE":
            expected_type = cfg.get("expected_type")
            if expected_type not in ALLOWED_EXPECTED_TYPES:
                raise ValueError(
                    f"DATA_TYPE rule requires 'expected_type' in {sorted(ALLOWED_EXPECTED_TYPES)}."
                )
            return {
                "expected_type": expected_type,
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        if rule_type == "MIN_LENGTH":
            min_len = cfg.get("min_length")
            if not isinstance(min_len, int) or isinstance(min_len, bool) or min_len < 0:
                raise ValueError("MIN_LENGTH rule requires integer 'min_length' >= 0.")
            return {
                "min_length": int(min_len),
                "strip_whitespace": bool(cfg.get("strip_whitespace", False)),
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        if rule_type == "MAX_LENGTH":
            max_len = cfg.get("max_length")
            if not isinstance(max_len, int) or isinstance(max_len, bool) or max_len < 0:
                raise ValueError("MAX_LENGTH rule requires integer 'max_length' >= 0.")
            return {
                "max_length": int(max_len),
                "strip_whitespace": bool(cfg.get("strip_whitespace", False)),
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        if rule_type == "ALLOWED_VALUES":
            allowed = cfg.get("allowed_values")
            if not isinstance(allowed, list) or len(allowed) == 0:
                raise ValueError(
                    "ALLOWED_VALUES rule requires a non-empty list 'allowed_values' in rule_config."
                )
            return {
                "allowed_values": allowed,
                "case_sensitive": bool(cfg.get("case_sensitive", True)),
                "allow_nulls": bool(cfg.get("allow_nulls", True)),
            }

        raise ValueError(f"Unsupported rule_type: {rule_type}")

    # ------------------------------------------------------------------
    # CRUD Operations
    # ------------------------------------------------------------------

    def create_rule(self, payload: QualityRuleCreate) -> QualityRule:
        if payload.dataset_id is not None:
            ds = self.dataset_service.get_dataset(payload.dataset_id)
            if not ds:
                raise LookupError(f"Dataset '{payload.dataset_id}' not found.")

        validated_cfg = self.validate_rule_definition(
            rule_type=payload.rule_type,
            severity=payload.severity,
            rule_config=payload.rule_config,
        )

        rule = QualityRule(
            rule_id=str(uuid.uuid4()),
            dataset_id=payload.dataset_id,
            rule_name=payload.rule_name.strip(),
            column_name=payload.column_name.strip(),
            rule_type=payload.rule_type,
            rule_config=validated_cfg,
            severity=payload.severity,
            enabled=payload.enabled,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        self.db.add(rule)
        self.db.commit()
        self.db.refresh(rule)
        return rule

    def list_rules(
        self,
        dataset_id: Optional[str] = None,
        include_global: bool = True,
        severity: Optional[str] = None,
        rule_type: Optional[str] = None,
        enabled: Optional[bool] = None,
        search: Optional[str] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> Tuple[List[QualityRule], int]:
        query = self.db.query(QualityRule)

        if dataset_id:
            if include_global:
                query = query.filter(
                    or_(
                        QualityRule.dataset_id == dataset_id,
                        QualityRule.dataset_id.is_(None),
                    )
                )
            else:
                query = query.filter(QualityRule.dataset_id == dataset_id)
        if severity:
            query = query.filter(QualityRule.severity == severity)
        if rule_type:
            query = query.filter(QualityRule.rule_type == rule_type)
        if enabled is not None:
            query = query.filter(QualityRule.enabled == enabled)
        if search:
            term = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    QualityRule.rule_name.ilike(term),
                    QualityRule.column_name.ilike(term),
                )
            )

        total = query.count()
        items = (
            query.order_by(QualityRule.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )
        return items, total

    def get_rule(self, rule_id: str) -> QualityRule:
        rule = self.db.query(QualityRule).filter(QualityRule.rule_id == rule_id).first()
        if not rule:
            raise LookupError(f"Quality rule '{rule_id}' not found.")
        return rule

    def update_rule(self, rule_id: str, payload: QualityRuleUpdate) -> QualityRule:
        rule = self.get_rule(rule_id)

        new_type = payload.rule_type or rule.rule_type
        new_severity = payload.severity or rule.severity
        new_config = payload.rule_config if payload.rule_config is not None else rule.rule_config

        validated_cfg = self.validate_rule_definition(
            rule_type=new_type,
            severity=new_severity,
            rule_config=new_config,
        )

        if payload.rule_name is not None:
            rule.rule_name = payload.rule_name.strip()
        if payload.column_name is not None:
            rule.column_name = payload.column_name.strip()
        if payload.rule_type is not None:
            rule.rule_type = payload.rule_type
        if payload.severity is not None:
            rule.severity = payload.severity
        if payload.enabled is not None:
            rule.enabled = payload.enabled
        rule.rule_config = validated_cfg
        rule.updated_at = datetime.utcnow()

        self.db.commit()
        self.db.refresh(rule)
        return rule

    def delete_rule(self, rule_id: str) -> None:
        rule = self.get_rule(rule_id)
        self.db.delete(rule)
        self.db.commit()

    # ------------------------------------------------------------------
    # Safe Assessment-Only Rule Evaluation
    # ------------------------------------------------------------------

    def _resolve_and_load_df(self, dataset: Dataset, target_type: str) -> pd.DataFrame:
        if target_type == "processed":
            file_path = self.dataset_service.get_processed_file_path(dataset.id)
            if not file_path or not Path(file_path).exists():
                raise LookupError(
                    f"Processed dataset file is not available for dataset '{dataset.dataset_name}'."
                )
        else:
            file_path = self.dataset_service.get_raw_file_path(dataset.id)
            if not file_path or not Path(file_path).exists():
                raise LookupError(
                    f"Raw dataset file is not found on disk for dataset '{dataset.dataset_name}'."
                )

        path_obj = Path(file_path)
        if path_obj.stat().st_size == 0:
            return pd.DataFrame()
        try:
            return read_dataset_into_df(path_obj)
        except pd.errors.EmptyDataError:
            return pd.DataFrame()

    @staticmethod
    def _null_like_mask(series: pd.Series) -> pd.Series:
        na_mask = series.isna()
        if (
            pd.api.types.is_object_dtype(series)
            or pd.api.types.is_string_dtype(series)
            or isinstance(series.dtype, pd.CategoricalDtype)
        ):
            blank_mask = series.fillna("").astype(str).str.strip() == ""
            return na_mask | blank_mask
        return na_mask

    def _evaluate_rule_mask(self, df: pd.DataFrame, rule: QualityRule) -> pd.Series:
        """Return boolean Series over df index where True indicates rule FAILURE."""
        series = df[rule.column_name]
        cfg = self.validate_rule_definition(rule.rule_type, rule.severity, rule.rule_config)
        null_like = self._null_like_mask(series)

        if rule.rule_type == "NOT_NULL":
            if cfg["treat_whitespace_as_null"]:
                return null_like
            return series.isna()

        if rule.rule_type == "UNIQUE":
            if cfg["ignore_nulls"]:
                return series.duplicated(keep=False) & (~null_like)
            return series.duplicated(keep=False)

        allow_nulls = cfg.get("allow_nulls", True)
        non_null_mask = ~null_like
        failed = pd.Series(False, index=df.index, dtype=bool)
        if not allow_nulls:
            failed = failed | null_like

        if not non_null_mask.any():
            return failed

        if rule.rule_type == "RANGE":
            min_v = cfg.get("min")
            max_v = cfg.get("max")
            inclusive = cfg.get("inclusive", True)

            num_s = pd.to_numeric(series, errors="coerce")
            valid_num = non_null_mask & num_s.notna() & np.isfinite(num_s)
            # Any non-null value that is not numeric fails RANGE check
            failed = failed | (non_null_mask & (~valid_num))

            if min_v is not None:
                out_low = (num_s < min_v) if inclusive else (num_s <= min_v)
                failed = failed | (valid_num & out_low)
            if max_v is not None:
                out_high = (num_s > max_v) if inclusive else (num_s >= max_v)
                failed = failed | (valid_num & out_high)
            return failed

        if rule.rule_type == "REGEX":
            flags = 0 if cfg["case_sensitive"] else re.IGNORECASE
            compiled = re.compile(cfg["pattern"], flags)
            matcher = compiled.fullmatch if cfg["match_mode"] == "fullmatch" else compiled.search
            non_null_vals = series[non_null_mask].tolist()
            invalid_flags = [not bool(matcher(_canonical_token(v, True))) for v in non_null_vals]
            failed.loc[non_null_mask] = invalid_flags
            return failed

        if rule.rule_type == "DATA_TYPE":
            expected = cfg["expected_type"]
            non_null_s = series[non_null_mask]
            if expected in ("integer", "float", "numeric"):
                parsed = pd.to_numeric(non_null_s, errors="coerce")
                valid = parsed.notna() & np.isfinite(parsed)
                if expected == "integer":
                    # Check integer equivalence and disallow decimal strings like '12.5'
                    valid = valid & (np.floor(parsed.fillna(0)) == parsed.fillna(0))
                failed.loc[non_null_mask] = ~valid.to_numpy()
            elif expected == "boolean":
                tokens = non_null_s.astype(str).str.strip().str.lower()
                failed.loc[non_null_mask] = ~tokens.isin(_BOOL_TOKENS).to_numpy()
            elif expected == "datetime":
                parsed_dt = pd.to_datetime(non_null_s.astype(str).str.strip(), errors="coerce", format="mixed")
                failed.loc[non_null_mask] = parsed_dt.isna().to_numpy()
            elif expected == "string":
                # Non-null non-empty strings pass
                failed.loc[non_null_mask] = False
            return failed

        if rule.rule_type == "MIN_LENGTH":
            min_len = cfg["min_length"]
            strip_ws = cfg["strip_whitespace"]
            vals = series[non_null_mask].astype(str)
            if strip_ws:
                vals = vals.str.strip()
            failed.loc[non_null_mask] = (vals.str.len() < min_len).to_numpy()
            return failed

        if rule.rule_type == "MAX_LENGTH":
            max_len = cfg["max_length"]
            strip_ws = cfg["strip_whitespace"]
            vals = series[non_null_mask].astype(str)
            if strip_ws:
                vals = vals.str.strip()
            failed.loc[non_null_mask] = (vals.str.len() > max_len).to_numpy()
            return failed

        if rule.rule_type == "ALLOWED_VALUES":
            case_sensitive = cfg["case_sensitive"]
            allowed_set = {_canonical_token(a, case_sensitive) for a in cfg["allowed_values"]}
            non_null_vals = series[non_null_mask].tolist()
            invalid_flags = [
                _canonical_token(v, case_sensitive) not in allowed_set for v in non_null_vals
            ]
            failed.loc[non_null_mask] = invalid_flags
            return failed

        return failed

    @staticmethod
    def _extract_failure_samples(
        df: pd.DataFrame,
        failed_mask: pd.Series,
        target_col: str,
        limit: int = MAX_STORED_FAILURE_SAMPLES,
    ) -> Dict[str, Any]:
        failed_df = df.loc[failed_mask]
        total_failed = int(len(failed_df))
        preview_cols = [target_col] + [c for c in list(df.columns)[:5] if c != target_col]
        samples = []
        for idx, row in failed_df.head(limit).iterrows():
            row_dict = {str(col): _safe_str(row[col], 120) for col in preview_cols}
            samples.append(
                {
                    "row_index": int(idx) + 1,
                    "column_name": target_col,
                    "value": _safe_str(row[target_col], 200),
                    "record_preview": row_dict,
                }
            )
        return _json_safe(
            {
                "count": total_failed,
                "truncated": total_failed > limit,
                "samples": samples,
            }
        )

    def execute_quality_check(
        self,
        dataset_id: str,
        target_type: str = "raw",
        profile_id: Optional[str] = None,
        run_id: Optional[str] = None,
        rule_ids: Optional[List[str]] = None,
        include_global_rules: bool = True,
    ) -> ExecuteQualityCheckResponse:
        dataset = self.dataset_service.get_dataset(dataset_id)
        if not dataset:
            raise LookupError(f"Dataset '{dataset_id}' not found.")

        df = self._resolve_and_load_df(dataset, target_type)
        total_rows = int(len(df))
        explicit_selection = bool(rule_ids)

        if explicit_selection:
            rules = (
                self.db.query(QualityRule)
                .filter(QualityRule.rule_id.in_(rule_ids))
                .order_by(QualityRule.created_at.asc())
                .all()
            )
            applicable_rules = [r for r in rules if r.enabled]
        else:
            q = self.db.query(QualityRule).filter(QualityRule.enabled.is_(True))
            if include_global_rules:
                q = q.filter(
                    or_(
                        QualityRule.dataset_id == dataset_id,
                        QualityRule.dataset_id.is_(None),
                    )
                )
            else:
                q = q.filter(QualityRule.dataset_id == dataset_id)
            applicable_rules = q.order_by(QualityRule.created_at.asc()).all()

        assessment_id = str(uuid.uuid4())
        assessment = QualityAssessment(
            assessment_id=assessment_id,
            dataset_id=dataset_id,
            profile_id=profile_id,
            target_type=target_type,
            total_rules=len(applicable_rules),
            successful_rules=0,
            failed_execution_rules=0,
            total_records_evaluated=0,
            overall_score=None,
            assessment_status="NOT_ASSESSED",
            assessment_summary={},
            created_at=datetime.utcnow(),
        )
        self.db.add(assessment)
        self.db.flush()

        evaluated_pairs: List[Tuple[QualityRule, QualityRuleResult]] = []
        available_columns = {str(c) for c in df.columns}

        for rule in applicable_rules:
            t0 = time.perf_counter()
            if rule.column_name not in available_columns:
                # Global rules not matching unrelated schemas are skipped unless explicitly selected
                is_error = (rule.dataset_id == dataset_id) or explicit_selection
                status = "error" if is_error else "skipped"
                msg = (
                    f"Column '{rule.column_name}' does not exist in dataset '{dataset.dataset_name}'."
                    if is_error
                    else f"Global rule skipped: column '{rule.column_name}' absent in dataset '{dataset.dataset_name}'."
                )
                result_obj = QualityRuleResult(
                    result_id=str(uuid.uuid4()),
                    rule_id=rule.rule_id,
                    dataset_id=dataset_id,
                    profile_id=profile_id,
                    run_id=run_id,
                    assessment_id=assessment_id,
                    target_type=target_type,
                    total_evaluated=0,
                    passed_count=0,
                    failed_count=0,
                    pass_percentage=0.0,
                    failure_percentage=0.0,
                    execution_status=status,
                    execution_message=msg,
                    failed_samples={"count": 0, "truncated": False, "samples": []},
                    execution_duration=round(time.perf_counter() - t0, 4),
                    executed_at=datetime.utcnow(),
                )
                evaluated_pairs.append((rule, result_obj))
                continue

            if total_rows == 0:
                result_obj = QualityRuleResult(
                    result_id=str(uuid.uuid4()),
                    rule_id=rule.rule_id,
                    dataset_id=dataset_id,
                    profile_id=profile_id,
                    run_id=run_id,
                    assessment_id=assessment_id,
                    target_type=target_type,
                    total_evaluated=0,
                    passed_count=0,
                    failed_count=0,
                    pass_percentage=0.0,
                    failure_percentage=0.0,
                    execution_status="success",
                    execution_message="Dataset has 0 records; rule evaluated 0 rows.",
                    failed_samples={"count": 0, "truncated": False, "samples": []},
                    execution_duration=round(time.perf_counter() - t0, 4),
                    executed_at=datetime.utcnow(),
                )
                evaluated_pairs.append((rule, result_obj))
                continue

            try:
                failed_mask = self._evaluate_rule_mask(df, rule)
                failed_count = int(failed_mask.sum())
                passed_count = total_rows - failed_count
                pass_pct = round((passed_count / total_rows) * 100.0, 2)
                fail_pct = round((failed_count / total_rows) * 100.0, 2)
                samples_payload = (
                    self._extract_failure_samples(df, failed_mask, rule.column_name)
                    if failed_count > 0
                    else {"count": 0, "truncated": False, "samples": []}
                )
                result_obj = QualityRuleResult(
                    result_id=str(uuid.uuid4()),
                    rule_id=rule.rule_id,
                    dataset_id=dataset_id,
                    profile_id=profile_id,
                    run_id=run_id,
                    assessment_id=assessment_id,
                    target_type=target_type,
                    total_evaluated=total_rows,
                    passed_count=passed_count,
                    failed_count=failed_count,
                    pass_percentage=pass_pct,
                    failure_percentage=fail_pct,
                    execution_status="success",
                    execution_message=None,
                    failed_samples=samples_payload,
                    execution_duration=round(time.perf_counter() - t0, 4),
                    executed_at=datetime.utcnow(),
                )
            except Exception as exc:
                result_obj = QualityRuleResult(
                    result_id=str(uuid.uuid4()),
                    rule_id=rule.rule_id,
                    dataset_id=dataset_id,
                    profile_id=profile_id,
                    run_id=run_id,
                    assessment_id=assessment_id,
                    target_type=target_type,
                    total_evaluated=0,
                    passed_count=0,
                    failed_count=0,
                    pass_percentage=0.0,
                    failure_percentage=0.0,
                    execution_status="error",
                    execution_message=f"Rule execution failed: {exc}",
                    failed_samples={"count": 0, "truncated": False, "samples": []},
                    execution_duration=round(time.perf_counter() - t0, 4),
                    executed_at=datetime.utcnow(),
                )
            evaluated_pairs.append((rule, result_obj))

        if evaluated_pairs:
            self.db.add_all([res for _, res in evaluated_pairs])

        scoring_metrics = QualityScoringService.compute_weighted_assessment_metrics(evaluated_pairs)
        assessment.total_rules = scoring_metrics["total_rules"]
        assessment.successful_rules = scoring_metrics["successful_rules"]
        assessment.failed_execution_rules = scoring_metrics["failed_execution_rules"]
        assessment.total_records_evaluated = scoring_metrics["total_records_evaluated"]
        assessment.overall_score = scoring_metrics["overall_score"]
        assessment.assessment_status = scoring_metrics["assessment_status"]
        assessment.assessment_summary = _json_safe(scoring_metrics["assessment_summary"])

        self.db.commit()
        self.db.refresh(assessment)

        result_responses = [
            QualityRuleResultResponse(
                **{
                    "result_id": res.result_id,
                    "rule_id": res.rule_id,
                    "dataset_id": res.dataset_id,
                    "profile_id": res.profile_id,
                    "run_id": res.run_id,
                    "assessment_id": res.assessment_id,
                    "target_type": res.target_type,
                    "total_evaluated": res.total_evaluated,
                    "passed_count": res.passed_count,
                    "failed_count": res.failed_count,
                    "pass_percentage": res.pass_percentage,
                    "failure_percentage": res.failure_percentage,
                    "execution_status": res.execution_status,
                    "execution_message": res.execution_message,
                    "failed_samples": res.failed_samples,
                    "execution_duration": res.execution_duration,
                    "executed_at": res.executed_at,
                    "rule_name": rule.rule_name,
                    "column_name": rule.column_name,
                    "rule_type": rule.rule_type,
                    "severity": rule.severity,
                }
            )
            for rule, res in evaluated_pairs
        ]

        return ExecuteQualityCheckResponse(
            assessment_id=assessment.assessment_id,
            dataset_id=assessment.dataset_id,
            target_type=assessment.target_type,
            total_rules=assessment.total_rules,
            successful_rules=assessment.successful_rules,
            failed_execution_rules=assessment.failed_execution_rules,
            total_records_evaluated=assessment.total_records_evaluated,
            overall_score=assessment.overall_score,
            assessment_status=assessment.assessment_status,
            assessment_summary=assessment.assessment_summary,
            created_at=assessment.created_at,
            results=result_responses,
        )

    # ------------------------------------------------------------------
    # Result Query & Failure Export
    # ------------------------------------------------------------------

    @staticmethod
    def _serialize_result(res: QualityRuleResult) -> QualityRuleResultResponse:
        rule = res.rule
        return QualityRuleResultResponse(
            result_id=res.result_id,
            rule_id=res.rule_id,
            dataset_id=res.dataset_id,
            profile_id=res.profile_id,
            run_id=res.run_id,
            assessment_id=res.assessment_id,
            target_type=res.target_type,
            total_evaluated=res.total_evaluated,
            passed_count=res.passed_count,
            failed_count=res.failed_count,
            pass_percentage=res.pass_percentage,
            failure_percentage=res.failure_percentage,
            execution_status=res.execution_status,
            execution_message=res.execution_message,
            failed_samples=res.failed_samples,
            execution_duration=res.execution_duration,
            executed_at=res.executed_at,
            rule_name=rule.rule_name if rule else None,
            column_name=rule.column_name if rule else None,
            rule_type=rule.rule_type if rule else None,
            severity=rule.severity if rule else None,
        )

    def list_dataset_results(
        self,
        dataset_id: str,
        target_type: Optional[str] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> Tuple[List[QualityRuleResultResponse], int, Optional[Dict[str, Any]]]:
        ds = self.dataset_service.get_dataset(dataset_id)
        if not ds:
            raise LookupError(f"Dataset '{dataset_id}' not found.")

        query = (
            self.db.query(QualityRuleResult)
            .options(joinedload(QualityRuleResult.rule))
            .filter(QualityRuleResult.dataset_id == dataset_id)
        )
        if target_type:
            query = query.filter(QualityRuleResult.target_type == target_type)

        total = query.count()
        items = (
            query.order_by(QualityRuleResult.executed_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        latest_assess = (
            self.db.query(QualityAssessment)
            .filter(QualityAssessment.dataset_id == dataset_id)
            .order_by(QualityAssessment.created_at.desc())
            .first()
        )
        latest_dict = None
        if latest_assess:
            latest_dict = {
                "assessment_id": latest_assess.assessment_id,
                "overall_score": latest_assess.overall_score,
                "assessment_status": latest_assess.assessment_status,
                "target_type": latest_assess.target_type,
                "created_at": latest_assess.created_at.isoformat(),
            }
        return [self._serialize_result(r) for r in items], total, latest_dict

    def get_result_detail(self, result_id: str) -> QualityRuleResultResponse:
        res = (
            self.db.query(QualityRuleResult)
            .options(joinedload(QualityRuleResult.rule))
            .filter(QualityRuleResult.result_id == result_id)
            .first()
        )
        if not res:
            raise LookupError(f"Quality rule result '{result_id}' not found.")
        return self._serialize_result(res)

    def get_result_failures(self, result_id: str, limit: int = MAX_EXPORT_FAILURES) -> Dict[str, Any]:
        res = (
            self.db.query(QualityRuleResult)
            .options(joinedload(QualityRuleResult.rule), joinedload(QualityRuleResult.dataset))
            .filter(QualityRuleResult.result_id == result_id)
            .first()
        )
        if not res:
            raise LookupError(f"Quality rule result '{result_id}' not found.")

        rule = res.rule
        dataset = res.dataset
        # Try live read-only scan if file is still present and rule succeeded with failures
        if rule and dataset and res.execution_status == "success" and res.failed_count > 0:
            try:
                df = self._resolve_and_load_df(dataset, res.target_type)
                if rule.column_name in df.columns and len(df) > 0:
                    failed_mask = self._evaluate_rule_mask(df, rule)
                    failed_df = df.loc[failed_mask]
                    samples = []
                    for idx, row in failed_df.head(limit).iterrows():
                        samples.append(
                            {
                                "row_index": int(idx) + 1,
                                "column_name": rule.column_name,
                                "value": _safe_str(row[rule.column_name], 250),
                                "record": {str(c): _safe_str(row[c], 120) for c in list(df.columns)[:20]},
                            }
                        )
                    return {
                        "result_id": res.result_id,
                        "rule_name": rule.rule_name,
                        "column_name": rule.column_name,
                        "rule_type": rule.rule_type,
                        "severity": rule.severity,
                        "failed_count": int(len(failed_df)),
                        "total_evaluated": int(len(df)),
                        "truncated": len(failed_df) > limit,
                        "source": "live",
                        "samples": samples,
                    }
            except Exception:
                pass

        cached = res.failed_samples or {}
        return {
            "result_id": res.result_id,
            "rule_name": rule.rule_name if rule else "",
            "column_name": rule.column_name if rule else "",
            "rule_type": rule.rule_type if rule else "",
            "severity": rule.severity if rule else "",
            "failed_count": res.failed_count,
            "total_evaluated": res.total_evaluated,
            "truncated": bool(cached.get("truncated", False)),
            "source": "cached",
            "samples": cached.get("samples", []),
        }

    def export_failures_bytes(
        self, result_id: str, export_format: str = "csv"
    ) -> Tuple[bytes, str, str]:
        data = self.get_result_failures(result_id)
        if export_format == "json":
            return (
                json.dumps(data, indent=2, default=str).encode("utf-8"),
                "application/json",
                f"rule_failures_{result_id}.json",
            )

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["row_index", "column_name", "failed_value", "record_context"])
        for sample in data["samples"]:
            ctx = sample.get("record") or sample.get("record_preview") or {}
            writer.writerow(
                [
                    sample.get("row_index"),
                    sample.get("column_name"),
                    sample.get("value"),
                    json.dumps(ctx, default=str),
                ]
            )
        return output.getvalue().encode("utf-8"), "text/csv", f"rule_failures_{result_id}.csv"
