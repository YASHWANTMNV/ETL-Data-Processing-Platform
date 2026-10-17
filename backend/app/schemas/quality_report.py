from datetime import datetime
from typing import Optional, Dict, Any
from pydantic import BaseModel, ConfigDict


class QualityReportResponse(BaseModel):
    id: str
    dataset_id: str
    run_id: Optional[str] = None
    total_records: int
    valid_records: int
    rejected_records: int
    duplicate_rows: int
    missing_values_count: int
    column_statistics: Dict[str, Any]
    validation_rules_applied: Dict[str, Any]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
