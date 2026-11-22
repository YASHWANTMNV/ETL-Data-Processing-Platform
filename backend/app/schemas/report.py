from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict


class TransformationLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    dataset_id: str
    run_id: str
    pipeline_id: str
    column_name: str
    row_identifier: str
    original_value: Optional[str] = None
    corrected_value: Optional[str] = None
    transformation_reason: str
    created_at: datetime


class DataQualityReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    dataset_id: str
    run_id: str
    dataset_name: Optional[str] = None
    original_rows: int
    final_rows: int
    original_columns: int
    final_columns: int
    missing_values_detected: int
    duplicates_detected: int
    invalid_values_detected: int
    outliers_detected: int
    quality_summary: Optional[Dict[str, Any]] = None
    report_path: Optional[str] = None
    created_at: datetime


class ReportListResponse(BaseModel):
    items: List[DataQualityReportResponse]
    total: int
    page: int
    page_size: int
