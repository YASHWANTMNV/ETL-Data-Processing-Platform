import csv
import io
import json
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session, selectinload

from app.models.dataset import Dataset
from app.models.profiling import DatasetProfile
from app.models.quality_rule_result import QualityAssessment, QualityRuleResult
from app.schemas.quality_score import QualityInsightItem, QualityInsightsResponse
from app.services.quality_scoring_service import QualityScoringService


class QualityInsightsService:
    """Deterministic Data Quality Insights & Recommendations Engine (Zero AI/LLM)."""

    def __init__(self, db: Session):
        self.db = db
        self.scoring_service = QualityScoringService(db)

    def generate_insights(
        self,
        dataset_id: str,
        profile_id: Optional[str] = None,
        assessment_id: Optional[str] = None,
    ) -> QualityInsightsResponse:
        dataset = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        # Resolve profile (specified or latest)
        profile: Optional[DatasetProfile] = None
        if profile_id:
            profile = (
                self.db.query(DatasetProfile)
                .options(selectinload(DatasetProfile.column_profiles))
                .filter(
                    DatasetProfile.profile_id == profile_id,
                    DatasetProfile.dataset_id == dataset_id,
                )
                .first()
            )
        else:
            profile = (
                self.db.query(DatasetProfile)
                .options(selectinload(DatasetProfile.column_profiles))
                .filter(DatasetProfile.dataset_id == dataset_id)
                .order_by(DatasetProfile.created_at.desc())
                .first()
            )

        # Resolve assessment (specified or latest)
        assessment: Optional[QualityAssessment] = None
        if assessment_id:
            assessment = (
                self.db.query(QualityAssessment)
                .options(selectinload(QualityAssessment.rule_results))
                .filter(
                    QualityAssessment.assessment_id == assessment_id,
                    QualityAssessment.dataset_id == dataset_id,
                )
                .first()
            )
        else:
            assessment = (
                self.db.query(QualityAssessment)
                .filter(QualityAssessment.dataset_id == dataset_id)
                .order_by(QualityAssessment.created_at.desc())
                .first()
            )

        insights: List[QualityInsightItem] = []
        recommendations: List[str] = []

        def _add_rec(text: str) -> None:
            if text not in recommendations:
                recommendations.append(text)

        # ------------------------------------------------------------------
        # 1. Assessment & Rule-Based Insights
        # ------------------------------------------------------------------
        if assessment is None:
            insights.append(
                QualityInsightItem(
                    insight_id="assessment-missing",
                    category="rule_failure",
                    severity="INFO",
                    title="Dataset Has Not Been Quality Assessed",
                    description=(
                        f"No quality rule execution exists yet for '{dataset.dataset_name}'."
                    ),
                    recommendation="Configure applicable quality rules and run a Quality Check to generate a weighted quality score.",
                    suggested_action="Open Quality Rules",
                )
            )
            _add_rec("Configure quality rules (NOT_NULL, UNIQUE, RANGE, REGEX, or DATA_TYPE) and execute an assessment.")
            assessment_status = "NOT_ASSESSED"
            overall_score = None
        else:
            assessment_status = assessment.assessment_status
            overall_score = assessment.overall_score
            summary = assessment.assessment_summary or {}

            if assessment_status == "ASSESSMENT_ERROR":
                err_list = summary.get("error_rules", [])
                first_msg = err_list[0].get("message") if err_list else "One or more rules failed during execution."
                insights.append(
                    QualityInsightItem(
                        insight_id="assessment-error",
                        category="rule_failure",
                        severity="CRITICAL",
                        title="Quality Assessment Execution Error",
                        description=(
                            f"All {assessment.failed_execution_rules} applicable rule(s) failed to evaluate. Detail: {first_msg}"
                        ),
                        metric_value=f"{assessment.failed_execution_rules} errors",
                        recommendation="Verify rule column names match the dataset schema or inspect rule configurations.",
                        suggested_action="Review Quality Rules",
                    )
                )
                _add_rec("Fix schema mismatches or rule configurations causing execution errors.")
            elif assessment_status == "NOT_ASSESSED":
                insights.append(
                    QualityInsightItem(
                        insight_id="assessment-not-evaluated",
                        category="rule_failure",
                        severity="INFO",
                        title="No Evaluable Rules Scored",
                        description="Either no enabled rules matched the dataset or 0 records were available to score.",
                        recommendation="Add dataset-specific rules or ensure the dataset contains records before scoring.",
                        suggested_action="Add Quality Rules",
                    )
                )
                _add_rec("Add enabled dataset-specific rules with matching column names and re-run assessment.")
            else:
                if assessment.failed_execution_rules > 0:
                    insights.append(
                        QualityInsightItem(
                            insight_id="partial-execution-errors",
                            category="rule_failure",
                            severity="WARNING",
                            title=f"{assessment.failed_execution_rules} Rule(s) Encountered Execution Errors",
                            description=(
                                "Errored rules were excluded from the weighted score denominator to avoid skewing metrics."
                            ),
                            metric_value=f"{assessment.failed_execution_rules} excluded",
                            recommendation="Fix column references or configuration in the errored rule(s).",
                        )
                    )
                    _add_rec("Inspect and repair errored quality rules excluded from score computation.")

                for idx, crit in enumerate(summary.get("critical_failures", [])[:5]):
                    insights.append(
                        QualityInsightItem(
                            insight_id=f"crit-fail-{idx}",
                            category="rule_failure",
                            severity="CRITICAL",
                            title=f"Critical Rule Failing: {crit['rule_name']}",
                            description=(
                                f"Column '{crit['column_name']}' ({crit['rule_type']}) failed {crit['failed_count']:,} "
                                f"of {crit['total_evaluated']:,} records ({crit['failure_percentage']}% failure rate)."
                            ),
                            affected_column=crit["column_name"],
                            metric_value=f"{crit['pass_percentage']}% pass",
                            recommendation=f"Inspect failing samples for '{crit['rule_name']}' and remediate invalid values in '{crit['column_name']}'.",
                            suggested_action="Inspect Failures",
                        )
                    )
                    _add_rec(
                        f"Remediate CRITICAL failures in '{crit['column_name']}' ({crit['rule_name']}: {crit['failed_count']:,} rows)."
                    )

                for idx, rf in enumerate(summary.get("rule_failures", [])):
                    if rf["severity"] != "CRITICAL" and rf["failed_count"] > 0 and rf["pass_percentage"] < 90.0:
                        insights.append(
                            QualityInsightItem(
                                insight_id=f"rule-warn-{idx}",
                                category="rule_failure",
                                severity="WARNING",
                                title=f"Quality Degradation on '{rf['column_name']}'",
                                description=(
                                    f"Rule '{rf['rule_name']}' ({rf['severity']}) passed {rf['pass_percentage']}% "
                                    f"({rf['failed_count']:,} failing rows)."
                                ),
                                affected_column=rf["column_name"],
                                metric_value=f"{rf['pass_percentage']}% pass",
                                recommendation=f"Apply ETL standardization or fix source formatting for '{rf['column_name']}'.",
                            )
                        )
                        _add_rec(
                            f"Review '{rf['rule_name']}' failures in '{rf['column_name']}' ({rf['failed_count']:,} affected records)."
                        )
                        if idx >= 4:
                            break

                if overall_score is not None and overall_score >= 95.0 and not summary.get("critical_failures"):
                    insights.append(
                        QualityInsightItem(
                            insight_id="high-quality-standing",
                            category="rule_failure",
                            severity="POSITIVE",
                            title="Excellent Dataset Quality Standing",
                            description=(
                                f"Dataset achieved a weighted score of {overall_score:.1f}/100 across "
                                f"{summary.get('scored_rules_count', 0)} active rules with zero CRITICAL failures."
                            ),
                            metric_value=f"{overall_score:.1f}/100",
                            recommendation="Continue monitoring on future uploads and post-ETL outputs.",
                        )
                    )

        # ------------------------------------------------------------------
        # 2. Profiling-Driven Insights
        # ------------------------------------------------------------------
        if profile is None:
            insights.append(
                QualityInsightItem(
                    insight_id="profile-missing",
                    category="schema_anomaly",
                    severity="INFO",
                    title="No Data Profile Generated",
                    description="Profiling metrics (distributions, duplicates, candidate keys) have not yet been computed.",
                    recommendation="Generate a data profile on the Data Profiling page to unlock structural insights.",
                    suggested_action="Generate Profile",
                )
            )
            _add_rec("Run Data Profiling to inspect column types, null percentages, and duplicate density.")
        else:
            p_sum = profile.profile_summary or {}

            # Duplicates
            if profile.duplicate_rows > 0:
                dup_pct = p_sum.get("duplicate_percentage", 0)
                insights.append(
                    QualityInsightItem(
                        insight_id="profile-duplicates",
                        category="duplicates",
                        severity="WARNING" if dup_pct < 10 else "CRITICAL",
                        title="Duplicate Records Detected",
                        description=(
                            f"Found {profile.duplicate_rows:,} duplicate rows ({dup_pct}%) in {profile.profile_type} dataset."
                        ),
                        metric_value=f"{profile.duplicate_rows:,} rows",
                        recommendation="Run the Duplicate Detector ETL pipeline or add a UNIQUE rule on identifier keys.",
                        suggested_action="Run ETL Engine",
                    )
                )
                _add_rec(f"Deduplicate {profile.duplicate_rows:,} duplicate record(s) via the ETL Engine.")

            # Empty columns
            empty_cols = p_sum.get("empty_columns", [])
            if empty_cols:
                insights.append(
                    QualityInsightItem(
                        insight_id="profile-empty-cols",
                        category="missing_data",
                        severity="WARNING",
                        title=f"{len(empty_cols)} Completely Empty Column(s)",
                        description=f"Column(s) contain 100% null or blank values: {', '.join(empty_cols[:5])}.",
                        affected_column=empty_cols[0],
                        metric_value=f"{len(empty_cols)} cols",
                        recommendation="Verify upstream mapping for completely empty columns or exclude unused attributes.",
                    )
                )
                _add_rec(f"Audit empty column(s): {', '.join(empty_cols[:5])}.")

            # Constant columns
            const_cols = p_sum.get("constant_columns", [])
            if const_cols:
                insights.append(
                    QualityInsightItem(
                        insight_id="profile-constant-cols",
                        category="constant_column",
                        severity="INFO",
                        title=f"{len(const_cols)} Constant-Value Column(s)",
                        description=f"Zero variance detected across: {', '.join(const_cols[:5])}.",
                        affected_column=const_cols[0],
                        metric_value=f"{len(const_cols)} cols",
                        recommendation="Verify whether single-value columns represent fixed metadata or broken extraction logic.",
                    )
                )

            # High null columns (>= 20%)
            for hnc in p_sum.get("high_null_columns", [])[:5]:
                col_n = hnc["column_name"]
                pct = hnc["null_percentage"]
                if col_n in empty_cols:
                    continue
                insights.append(
                    QualityInsightItem(
                        insight_id=f"high-null-{col_n}",
                        category="missing_data",
                        severity="WARNING" if pct < 50 else "CRITICAL",
                        title=f"High Missing Rate in '{col_n}'",
                        description=f"Column '{col_n}' is missing {pct}% of values.",
                        affected_column=col_n,
                        metric_value=f"{pct}% null",
                        recommendation=f"Run Missing Value Handler imputation or configure NOT_NULL threshold checks on '{col_n}'.",
                    )
                )
                _add_rec(f"Address {pct}% missing rate in column '{col_n}'.")

            # Mixed patterns / whitespace on individual columns
            mixed_count = 0
            for cp in profile.column_profiles:
                extra = cp.additional_stats or {}
                if extra.get("mixed_type_warning"):
                    mixed_count += 1
                    if mixed_count <= 3:
                        insights.append(
                            QualityInsightItem(
                                insight_id=f"mixed-{cp.column_name}",
                                category="schema_anomaly",
                                severity="WARNING",
                                title=f"Mixed Pattern / Type Anomaly in '{cp.column_name}'",
                                description=str(extra["mixed_type_warning"]),
                                affected_column=cp.column_name,
                                metric_value=f"{extra.get('invalid_pattern_count', 'mixed')} rows",
                                recommendation=f"Run Data Type Validator or add a DATA_TYPE / REGEX rule on '{cp.column_name}'.",
                            )
                        )
                        _add_rec(f"Standardize mixed values detected in '{cp.column_name}'.")

            # Primary key discovery
            pks = p_sum.get("candidate_primary_keys", [])
            comp_keys = p_sum.get("composite_key_suggestions", [])
            if pks:
                insights.append(
                    QualityInsightItem(
                        insight_id="pk-discovery",
                        category="key_discovery",
                        severity="POSITIVE",
                        title="Candidate Primary Key(s) Identified",
                        description=f"Unique non-null identifier candidate(s): {', '.join(pks[:4])}.",
                        affected_column=pks[0],
                        metric_value=f"{len(pks)} key(s)",
                        recommendation=f"Enforce NOT_NULL and UNIQUE rules on '{pks[0]}' to protect referential integrity.",
                    )
                )
            elif comp_keys:
                formatted_pairs = ", ".join(f"({' + '.join(p)})" for p in comp_keys[:2])
                insights.append(
                    QualityInsightItem(
                        insight_id="composite-key-discovery",
                        category="key_discovery",
                        severity="INFO",
                        title="Composite Unique Key Candidate(s) Suggested",
                        description=f"No single-column PK exists, but unique combinations were found: {formatted_pairs}.",
                        recommendation="Consider enforcing composite uniqueness checks during downstream reporting.",
                    )
                )

            # Raw vs Processed Improvement comparison if both exist
            raw_latest = (
                self.db.query(DatasetProfile)
                .filter(
                    DatasetProfile.dataset_id == dataset_id,
                    DatasetProfile.profile_type == "raw",
                )
                .order_by(DatasetProfile.created_at.desc())
                .first()
            )
            proc_latest = (
                self.db.query(DatasetProfile)
                .filter(
                    DatasetProfile.dataset_id == dataset_id,
                    DatasetProfile.profile_type == "processed",
                )
                .order_by(DatasetProfile.created_at.desc())
                .first()
            )
            if raw_latest and proc_latest:
                null_drop = round(raw_latest.missing_percentage - proc_latest.missing_percentage, 2)
                dup_drop = raw_latest.duplicate_rows - proc_latest.duplicate_rows
                if null_drop > 0 or dup_drop > 0:
                    insights.append(
                        QualityInsightItem(
                            insight_id="post-etl-improvement",
                            category="post_etl",
                            severity="POSITIVE",
                            title="Measurable Quality Gain After ETL Processing",
                            description=(
                                f"ETL processing reduced missingness by {max(0.0, null_drop)}% and eliminated {max(0, dup_drop):,} duplicate rows."
                            ),
                            metric_value=f"-{max(0.0, null_drop)}% nulls",
                            recommendation="Use the processed dataset file as the authoritative analytical source.",
                        )
                    )

        return QualityInsightsResponse(
            dataset_id=dataset.id,
            dataset_name=dataset.dataset_name,
            profile_id=profile.profile_id if profile else None,
            assessment_id=assessment.assessment_id if assessment else None,
            assessment_status=assessment_status,
            overall_score=overall_score,
            generated_at=datetime.utcnow(),
            insights=insights,
            recommendations=recommendations,
        )

    def export_quality_report_bytes(
        self,
        dataset_id: str,
        export_format: str = "json",
    ) -> Tuple[bytes, str, str]:
        score_data = self.scoring_service.get_dataset_quality_score(dataset_id)
        insights_data = self.generate_insights(dataset_id)
        history_data = self.scoring_service.get_quality_history(dataset_id, limit=25)

        if export_format == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(
                [
                    "section",
                    "item_name",
                    "severity_or_status",
                    "metric_value",
                    "detail",
                    "recommendation",
                ]
            )
            writer.writerow(
                [
                    "OVERALL_SCORE",
                    score_data.dataset_name,
                    score_data.assessment_status,
                    score_data.overall_score if score_data.overall_score is not None else "NOT_ASSESSED",
                    f"Target: {score_data.latest_assessment.target_type if score_data.latest_assessment else 'N/A'}",
                    "",
                ]
            )
            for rf in score_data.rule_failures:
                writer.writerow(
                    [
                        "RULE_RESULT",
                        f"{rf['rule_name']} ({rf['column_name']})",
                        rf["severity"],
                        f"{rf['pass_percentage']}% pass ({rf['failed_count']} failed)",
                        f"Rule type: {rf['rule_type']}",
                        "",
                    ]
                )
            for ins in insights_data.insights:
                writer.writerow(
                    [
                        "INSIGHT",
                        ins.title,
                        ins.severity,
                        ins.metric_value or "",
                        ins.description,
                        ins.recommendation,
                    ]
                )
            return (
                output.getvalue().encode("utf-8"),
                "text/csv",
                f"quality_report_{dataset_id}.csv",
            )

        report_payload: Dict[str, Any] = {
            "report_generated_at": datetime.utcnow().isoformat(),
            "dataset_id": score_data.dataset_id,
            "dataset_name": score_data.dataset_name,
            "quality_score": score_data.model_dump(mode="json"),
            "insights_and_recommendations": insights_data.model_dump(mode="json"),
            "score_history": history_data.model_dump(mode="json"),
        }
        return (
            json.dumps(report_payload, indent=2, default=str).encode("utf-8"),
            "application/json",
            f"quality_report_{dataset_id}.json",
        )
