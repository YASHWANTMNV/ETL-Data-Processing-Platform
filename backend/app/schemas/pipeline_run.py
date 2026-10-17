from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict


class TaskLogResponse(BaseModel):
    id: str
    run_id: str
    task_name: str
    status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    records_processed: Optional[int] = 0
    records_rejected: Optional[int] = 0
    log_excerpt: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PipelineRunCreate(BaseModel):
    trigger_type: str = Field(default="manual")


class PipelineRunResponse(BaseModel):
    id: str
    dataset_id: str
    airflow_dag_run_id: Optional[str] = None
    status: str
    trigger_type: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[float] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    task_logs: List[TaskLogResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PipelineRunListResponse(BaseModel):
    items: List[PipelineRunResponse]
    total: int
    page: int
    page_size: int
