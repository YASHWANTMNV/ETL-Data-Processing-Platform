from datetime import datetime
from typing import Optional, List, Dict, Any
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


class PipelineJobResponse(BaseModel):
    id: str
    run_id: str
    dataset_id: str
    status: str
    priority: int
    retry_count: int
    max_retries: int
    worker_id: Optional[str] = None
    payload: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PipelineRunResponse(BaseModel):
    id: str
    dataset_id: str
    job_id: Optional[str] = None
    worker_id: Optional[str] = None
    airflow_dag_run_id: Optional[str] = None  # Backward compatibility
    status: str
    trigger_type: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[float] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    job: Optional[PipelineJobResponse] = None
    task_logs: List[TaskLogResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PipelineRunListResponse(BaseModel):
    items: List[PipelineRunResponse]
    total: int
    page: int
    page_size: int
