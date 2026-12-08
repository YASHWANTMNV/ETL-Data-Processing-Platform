from datetime import datetime
from typing import Optional, List, Dict, Any, Literal
from pydantic import BaseModel, Field


class ProfileGenerateRequest(BaseModel):
    profile_type: Literal["raw", "processed"] = Field(default="raw")
    run_id: Optional[str] = Field(default=None)


class ColumnProfileResponse(BaseModel):
    id: str
    profile_id: str
    column_name: str
    inferred_type: str
    null_count: int
    null_percentage: float
    unique_count: int
    unique_percentage: float
    empty_string_count: int
    min_value: Optional[str] = None
    max_value: Optional[str] = None
    mean_value: Optional[float] = None
    median_value: Optional[float] = None
    std_deviation: Optional[float] = None
    q1_value: Optional[float] = None
    q3_value: Optional[float] = None
    is_constant: bool
    additional_stats: Optional[Dict[str, Any]] = None

    model_config = {"from_attributes": True}


class DatasetProfileResponse(BaseModel):
    profile_id: str
    dataset_id: str
    run_id: Optional[str] = None
    profile_type: str
    source_file_size: int
    total_rows: int
    total_columns: int
    total_nulls: int
    missing_percentage: float
    duplicate_rows: int
    empty_columns_count: int
    constant_columns_count: int
    sampled: bool
    sampling_methodology: Optional[str] = None
    profile_summary: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class DatasetProfileDetailResponse(DatasetProfileResponse):
    column_profiles: List[ColumnProfileResponse] = []


class DatasetProfileListResponse(BaseModel):
    profiles: List[DatasetProfileResponse]
    total: int
    page: int
    page_size: int


class ColumnProfileListResponse(BaseModel):
    profile_id: str
    columns: List[ColumnProfileResponse]
    total: int


class ProfileCompareRequest(BaseModel):
    baseline_profile_id: str
    comparison_profile_id: str


class ColumnComparisonItem(BaseModel):
    column_name: str
    status: str  # matched, added, removed, type_changed
    baseline_type: Optional[str] = None
    comparison_type: Optional[str] = None
    baseline_null_pct: Optional[float] = None
    comparison_null_pct: Optional[float] = None
    null_pct_delta: Optional[float] = None
    baseline_unique_count: Optional[int] = None
    comparison_unique_count: Optional[int] = None
    unique_count_delta: Optional[int] = None
    baseline_mean: Optional[float] = None
    comparison_mean: Optional[float] = None


class ProfileComparisonResponse(BaseModel):
    baseline_profile: DatasetProfileResponse
    comparison_profile: DatasetProfileResponse
    comparable: bool
    comparability_warnings: List[str] = []
    dataset_deltas: Dict[str, Any]
    column_comparisons: List[ColumnComparisonItem]
