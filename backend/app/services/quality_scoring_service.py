from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session, selectinload

from app.models.dataset import Dataset
from app.models.quality_rule import QualityRule
from app.models.quality_rule_result import QualityAssessment, QualityRuleResult
from app.schemas.quality_score import (
    AssessmentComparisonResponse,
    ColumnQualitySummaryItem,
    CriticalRuleFailureItem,
    QualityAssessmentResponse,
    QualityHistoryResponse,
    QualityScoreResponse,
    SeverityBreakdownItem,
)

SEVERITY_WEIGHTS: Dict[str, float] = {
    "CRITICAL": 3.0,
    "WARNING": 2.0,
    "INFO": 1.0,
}

SEVERITY_ORDER: Dict[str, int] = {
    "CRITICAL": 3,
    "WARNING": 2,
    "INFO": 1,
}


class QualityScoringService:
    """Deterministic Weighted Data Quality Scoring Service (CRITICAL=3, WARNING=2, INFO=1)."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def compute_weighted_assessment_metrics(
        evaluated_pairs: List[Tuple[QualityRule, QualityRuleResult]]
    ) -> Dict[str, Any]:
        """Compute deterministic score & breakdowns excluding error/skipped/0-row rules."""
        total_rules = len(evaluated_pairs)
        successful_results: List[Tuple[QualityRule, QualityRuleResult]] = []
        error_results: List[Tuple[QualityRule, QualityRuleResult]] = []
        skipped_results: List[Tuple[QualityRule, QualityRuleResult]] = []

        for rule, res in evaluated_pairs:
            if res.execution_status == "success":
                successful_results.append((rule, res))
            elif res.execution_status == "error":
                error_results.append((rule, res))
            else:
                skipped_results.append((rule, res))

        # Only rules that succeeded AND evaluated >= 1 record enter the score denominator
        scored_pairs = [
            (rule, res) for rule, res in successful_results if res.total_evaluated > 0
        ]

        if not scored_pairs:
            status = "ASSESSMENT_ERROR" if error_results else "NOT_ASSESSED"
            overall_score: Optional[float] = None
        else:
            weighted_sum = sum(
                SEVERITY_WEIGHTS.get(rule.severity, 1.0) * float(res.pass_percentage)
                for rule, res in scored_pairs
            )
            weight_total = sum(
                SEVERITY_WEIGHTS.get(rule.severity, 1.0) for rule, _ in scored_pairs
            )
            overall_score = round(weighted_sum / weight_total, 2) if weight_total > 0 else None
            status = "ASSESSED" if overall_score is not None else "NOT_ASSESSED"

        max_records = max((res.total_evaluated for _, res in evaluated_pairs), default=0)

        # Severity breakdown
        severity_breakdown: List[Dict[str, Any]] = []
        for sev in ("CRITICAL", "WARNING", "INFO"):
            weight = SEVERITY_WEIGHTS[sev]
            sev_pairs = [(r, res) for r, res in evaluated_pairs if r.severity == sev]
            sev_scored = [(r, res) for r, res in scored_pairs if r.severity == sev]
            sev_errors = [res for r, res in error_results if r.severity == sev]
            passed_100 = sum(1 for _, res in sev_scored if res.failed_count == 0)
            failing = sum(1 for _, res in sev_scored if res.failed_count > 0)
            w_avg = (
                round(
                    sum(float(res.pass_percentage) for _, res in sev_scored) / len(sev_scored),
                    2,
                )
                if sev_scored
                else None
            )
            severity_breakdown.append(
                SeverityBreakdownItem(
                    severity=sev,
                    weight=weight,
                    total_rules=len(sev_pairs),
                    evaluated_rules=len(sev_scored),
                    passed_rules=passed_100,
                    failing_rules=failing,
                    error_rules=len(sev_errors),
                    weighted_pass_percentage=w_avg,
                ).model_dump()
            )

        # Critical failures list
        critical_failures = [
            CriticalRuleFailureItem(
                result_id=res.result_id,
                rule_id=rule.rule_id,
                rule_name=rule.rule_name,
                column_name=rule.column_name,
                rule_type=rule.rule_type,
                failed_count=res.failed_count,
                total_evaluated=res.total_evaluated,
                pass_percentage=round(float(res.pass_percentage), 2),
                failure_percentage=round(float(res.failure_percentage), 2),
            ).model_dump()
            for rule, res in scored_pairs
            if rule.severity == "CRITICAL" and res.failed_count > 0
        ]

        # Column quality rollup
        col_buckets: Dict[str, List[Tuple[QualityRule, QualityRuleResult]]] = {}
        for rule, res in scored_pairs:
            col_buckets.setdefault(rule.column_name, []).append((rule, res))

        column_quality: List[Dict[str, Any]] = []
        for col_name, items in sorted(col_buckets.items()):
            pass_rates = [float(res.pass_percentage) for _, res in items]
            passed_cnt = sum(1 for _, res in items if res.failed_count == 0)
            failing_items = [(r, res) for r, res in items if res.failed_count > 0]
            worst_sev: Optional[str] = None
            if failing_items:
                worst_sev = max(
                    (r.severity for r, _ in failing_items),
                    key=lambda s: SEVERITY_ORDER.get(s, 0),
                )
            column_quality.append(
                ColumnQualitySummaryItem(
                    column_name=col_name,
                    rules_evaluated=len(items),
                    passed_rules=passed_cnt,
                    failing_rules=len(failing_items),
                    min_pass_percentage=round(min(pass_rates), 2),
                    avg_pass_percentage=round(sum(pass_rates) / len(pass_rates), 2),
                    worst_severity=worst_sev,
                ).model_dump()
            )

        # Rule failure chart data
        rule_failures = sorted(
            [
                {
                    "result_id": res.result_id,
                    "rule_id": rule.rule_id,
                    "rule_name": rule.rule_name,
                    "column_name": rule.column_name,
                    "rule_type": rule.rule_type,
                    "severity": rule.severity,
                    "passed_count": res.passed_count,
                    "failed_count": res.failed_count,
                    "total_evaluated": res.total_evaluated,
                    "pass_percentage": round(float(res.pass_percentage), 2),
                    "failure_percentage": round(float(res.failure_percentage), 2),
                }
                for rule, res in scored_pairs
            ],
            key=lambda x: (-x["failed_count"], x["pass_percentage"]),
        )

        passed_rules_total = sum(1 for _, res in scored_pairs if res.failed_count == 0)
        failing_rules_total = sum(1 for _, res in scored_pairs if res.failed_count > 0)

        return {
            "total_rules": total_rules,
            "successful_rules": len(successful_results),
            "failed_execution_rules": len(error_results),
            "total_records_evaluated": max_records,
            "overall_score": overall_score,
            "assessment_status": status,
            "assessment_summary": {
                "weight_map": SEVERITY_WEIGHTS,
                "scored_rules_count": len(scored_pairs),
                "skipped_rules_count": len(skipped_results),
                "passed_rules_count": passed_rules_total,
                "failing_rules_count": failing_rules_total,
                "error_rules": [
                    {
                        "rule_id": r.rule_id,
                        "rule_name": r.rule_name,
                        "column_name": r.column_name,
                        "message": res.execution_message,
                    }
                    for r, res in error_results
                ],
                "severity_breakdown": severity_breakdown,
                "critical_failures": critical_failures,
                "column_quality": column_quality,
                "rule_failures": rule_failures,
            },
        }

    def get_dataset_quality_score(
        self,
        dataset_id: str,
        target_type: Optional[str] = None,
    ) -> QualityScoreResponse:
        dataset = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        query = self.db.query(QualityAssessment).filter(QualityAssessment.dataset_id == dataset_id)
        if target_type:
            query = query.filter(QualityAssessment.target_type == target_type)

        latest = query.order_by(QualityAssessment.created_at.desc()).first()
        if not latest:
            return QualityScoreResponse(
                dataset_id=dataset.id,
                dataset_name=dataset.dataset_name,
                assessment_status="NOT_ASSESSED",
                overall_score=None,
                latest_assessment=None,
            )

        summary = latest.assessment_summary or {}
        return QualityScoreResponse(
            dataset_id=dataset.id,
            dataset_name=dataset.dataset_name,
            assessment_status=latest.assessment_status,
            overall_score=latest.overall_score,
            latest_assessment=QualityAssessmentResponse.model_validate(latest),
            severity_breakdown=[
                SeverityBreakdownItem(**item) for item in summary.get("severity_breakdown", [])
            ],
            critical_failures=[
                CriticalRuleFailureItem(**item) for item in summary.get("critical_failures", [])
            ],
            column_quality=[
                ColumnQualitySummaryItem(**item) for item in summary.get("column_quality", [])
            ],
            rule_failures=summary.get("rule_failures", []),
        )

    def get_quality_history(self, dataset_id: str, limit: int = 50) -> QualityHistoryResponse:
        dataset = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        assessments = (
            self.db.query(QualityAssessment)
            .filter(QualityAssessment.dataset_id == dataset_id)
            .order_by(QualityAssessment.created_at.asc())
            .limit(limit)
            .all()
        )
        return QualityHistoryResponse(
            dataset_id=dataset.id,
            assessments=[QualityAssessmentResponse.model_validate(a) for a in assessments],
            total=len(assessments),
        )

    def get_assessment_detail(self, assessment_id: str) -> QualityAssessment:
        assessment = (
            self.db.query(QualityAssessment)
            .options(selectinload(QualityAssessment.rule_results))
            .filter(QualityAssessment.assessment_id == assessment_id)
            .first()
        )
        if not assessment:
            raise ValueError(f"Quality assessment '{assessment_id}' not found.")
        return assessment

    def compare_assessments(
        self, baseline_id: str, comparison_id: str
    ) -> AssessmentComparisonResponse:
        baseline = self.get_assessment_detail(baseline_id)
        comparison = self.get_assessment_detail(comparison_id)

        b_sum = baseline.assessment_summary or {}
        c_sum = comparison.assessment_summary or {}

        score_delta: Optional[float] = None
        if baseline.overall_score is not None and comparison.overall_score is not None:
            score_delta = round(comparison.overall_score - baseline.overall_score, 2)

        b_rules = {item["rule_id"]: item for item in b_sum.get("rule_failures", [])}
        c_rules = {item["rule_id"]: item for item in c_sum.get("rule_failures", [])}
        all_rule_ids = list(dict.fromkeys(list(b_rules.keys()) + list(c_rules.keys())))

        rule_deltas: List[Dict[str, Any]] = []
        for rid in all_rule_ids:
            br = b_rules.get(rid)
            cr = cr_item = c_rules.get(rid)
            ref = cr_item or br
            b_pass = br["pass_percentage"] if br else None
            c_pass = cr["pass_percentage"] if cr else None
            delta = (
                round(c_pass - b_pass, 2)
                if (b_pass is not None and c_pass is not None)
                else None
            )
            rule_deltas.append(
                {
                    "rule_id": rid,
                    "rule_name": ref["rule_name"],
                    "column_name": ref["column_name"],
                    "severity": ref["severity"],
                    "baseline_pass_pct": b_pass,
                    "comparison_pass_pct": c_pass,
                    "pass_pct_delta": delta,
                    "baseline_failed": br["failed_count"] if br else None,
                    "comparison_failed": cr["failed_count"] if cr else None,
                }
            )

        return AssessmentComparisonResponse(
            baseline_assessment=QualityAssessmentResponse.model_validate(baseline),
            comparison_assessment=QualityAssessmentResponse.model_validate(comparison),
            score_delta=score_delta,
            passed_rules_delta=c_sum.get("passed_rules_count", 0) - b_sum.get("passed_rules_count", 0),
            failing_rules_delta=c_sum.get("failing_rules_count", 0) - b_sum.get("failing_rules_count", 0),
            rule_deltas=rule_deltas,
        )
