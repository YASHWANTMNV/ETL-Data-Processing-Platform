from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


RuleTypeLiteral = Literal[
    "NOT_NULL",
    "UNIQUE",
    "RANGE",
    "REGEX",
    "DATA_TYPE",
    "MIN_LENGTH",
    "MAX_LENGTH",
    "ALLOWED_VALUES",
]

SeverityLiteral = Literal["CRITICAL", "WARNING", "INFO"]


class QualityRuleCreate(BaseModel):
    dataset_id: Optional[str] = Field(default=None, description="NULL for a reusable global rule")
    rule_name: str = Field(..., min_length=2, max_length=150)
    column_name: str = Field(..., min_length=1, max_length=255)
    rule_type: RuleTypeLiteral
    rule_config: Optional[Dict[str, Any]] = Field(default_factory=dict)
    severity: SeverityLiteral = Field(default="WARNING")
    enabled: bool = Field(default=True)


class QualityRuleUpdate(BaseModel):
    rule_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    column_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    rule_type: Optional[RuleTypeLiteral] = Field(default=None)
    rule_config: Optional[Dict[str, Any]] = Field(default=None)
    severity: Optional[SeverityLiteral] = Field(default=None)
    enabled: Optional[bool] = Field(default=None)


class QualityRuleResponse(BaseModel):
    rule_id: str
    dataset_id: Optional[str] = None
    rule_name: str
    column_name: str
    rule_type: str
    rule_config: Optional[Dict[str, Any]] = None
    severity: str
    enabled: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class QualityRuleListResponse(BaseModel):
    rules: List[QualityRuleResponse]
    total: int
    page: int
    page_size: int


class ExecuteQualityCheckRequest(BaseModel):
    target_type: Literal["raw", "processed"] = Field(default="raw")
    profile_id: Optional[str] = Field(default=None)
    run_id: Optional[str] = Field(default=None)
    rule_ids: Optional[List[str]] = Field(default=None)
    include_global_rules: bool = Field(default=True)


class QualityRuleResultResponse(BaseModel):
    result_id: str
    rule_id: str
    dataset_id: str
    profile_id: Optional[str] = None
    run_id: Optional[str] = None
    assessment_id: Optional[str] = None
    target_type: str
    total_evaluated: int
    passed_count: int
    failed_count: int
    pass_percentage: float
    failure_percentage: float
    execution_status: str
    execution_message: Optional[str] = None
    failed_samples: Optional[Dict[str, Any]] = None
    execution_duration: float
    executed_at: datetime
    rule_name: Optional[str] = None
    column_name: Optional[str] = None
    rule_type: Optional[str] = None
    severity: Optional[str] = None

    model_config = {"from_attributes": True}


class QualityRuleResultListResponse(BaseModel):
    results: List[QualityRuleResultResponse]
    total: int
    page: int
    page_size: int
    latest_assessment: Optional[Dict[str, Any]] = None


class ExecuteQualityCheckResponse(BaseModel):
    assessment_id: str
    dataset_id: str
    target_type: str
    total_rules: int
    successful_rules: int
    failed_execution_rules: int
    total_records_evaluated: int
    overall_score: Optional[float] = None
    assessment_status: str
    assessment_summary: Optional[Dict[str, Any]] = None
    created_at: datetime
    results: List[QualityRuleResultResponse]
