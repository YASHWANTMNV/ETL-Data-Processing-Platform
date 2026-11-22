from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict


class PipelineResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    pipeline_name: str
    description: Optional[str] = None
    module_name: str
    enabled: bool
    execution_order: int
    configuration: Optional[Dict[str, Any]] = None
    created_at: datetime


class PipelineToggleRequest(BaseModel):
    enabled: Optional[bool] = None
    configuration: Optional[Dict[str, Any]] = None


class PipelineListResponse(BaseModel):
    items: List[PipelineResponse]
    total: int
