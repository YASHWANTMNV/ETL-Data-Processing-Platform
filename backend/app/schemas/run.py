from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict


class PipelineRunDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    run_id: str
    pipeline_id: str
    pipeline_name: Optional[str] = None
    detected_count: int
    modified_count: int
    removed_count: int
    flagged_count: int
    execution_status: str
    execution_details: Optional[Dict[str, Any]] = None


class PipelineRunResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    dataset_id: str
    dataset_name: Optional[str] = None
    status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    execution_duration: Optional[float] = None
    error_message: Optional[str] = None
    details: List[PipelineRunDetailResponse] = []


class PipelineRunListResponse(BaseModel):
    items: List[PipelineRunResponse]
    total: int
    page: int
    page_size: int


class ProcessDatasetRequest(BaseModel):
    trigger_type: Optional[str] = "manual"
