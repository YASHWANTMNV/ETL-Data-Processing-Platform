from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class SeverityBreakdownItem(BaseModel):
    severity: str
    weight: float
    total_rules: int
    evaluated_rules: int
    passed_rules: int
    failing_rules: int
    error_rules: int
    weighted_pass_percentage: Optional[float] = None


class ColumnQualitySummaryItem(BaseModel):
    column_name: str
    rules_evaluated: int
    passed_rules: int
    failing_rules: int
    min_pass_percentage: float
    avg_pass_percentage: float
    worst_severity: Optional[str] = None


class CriticalRuleFailureItem(BaseModel):
    result_id: str
    rule_id: str
    rule_name: str
    column_name: str
    rule_type: str
    failed_count: int
    total_evaluated: int
    pass_percentage: float
    failure_percentage: float


class QualityAssessmentResponse(BaseModel):
    assessment_id: str
    dataset_id: str
    profile_id: Optional[str] = None
    target_type: str
    total_rules: int
    successful_rules: int
    failed_execution_rules: int
    total_records_evaluated: int
    overall_score: Optional[float] = None
    assessment_status: str
    assessment_summary: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class QualityScoreResponse(BaseModel):
    dataset_id: str
    dataset_name: str
    assessment_status: str  # ASSESSED, NOT_ASSESSED, ASSESSMENT_ERROR
    overall_score: Optional[float] = None
    latest_assessment: Optional[QualityAssessmentResponse] = None
    severity_breakdown: List[SeverityBreakdownItem] = []
    critical_failures: List[CriticalRuleFailureItem] = []
    column_quality: List[ColumnQualitySummaryItem] = []
    rule_failures: List[Dict[str, Any]] = []


class QualityHistoryResponse(BaseModel):
    dataset_id: str
    assessments: List[QualityAssessmentResponse]
    total: int


class AssessmentComparisonResponse(BaseModel):
    baseline_assessment: QualityAssessmentResponse
    comparison_assessment: QualityAssessmentResponse
    score_delta: Optional[float] = None
    passed_rules_delta: int
    failing_rules_delta: int
    rule_deltas: List[Dict[str, Any]] = []


class QualityInsightItem(BaseModel):
    insight_id: str
    category: str  # missing_data, duplicates, schema_anomaly, rule_failure, constant_column, key_discovery, post_etl
    severity: str  # CRITICAL, WARNING, INFO, POSITIVE
    title: str
    description: str
    affected_column: Optional[str] = None
    metric_value: Optional[str] = None
    recommendation: str
    suggested_action: Optional[str] = None


class QualityInsightsResponse(BaseModel):
    dataset_id: str
    dataset_name: str
    profile_id: Optional[str] = None
    assessment_id: Optional[str] = None
    assessment_status: str
    overall_score: Optional[float] = None
    generated_at: datetime
    insights: List[QualityInsightItem]
    recommendations: List[str]
