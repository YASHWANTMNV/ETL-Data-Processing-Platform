from typing import Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.pipeline_registry import PipelineRegistryService
from app.schemas.pipeline import PipelineResponse, PipelineListResponse, PipelineToggleRequest

router = APIRouter(prefix="/pipelines", tags=["Pipelines"])


@router.get("", response_model=PipelineListResponse)
def list_pipelines(db: Session = Depends(get_db)):
    """Returns all registered pipelines ordered by execution order."""
    service = PipelineRegistryService(db)
    pipelines = service.list_pipelines()
    return PipelineListResponse(
        items=[PipelineResponse.model_validate(p) for p in pipelines],
        total=len(pipelines)
    )


@router.get("/{pipeline_id}", response_model=PipelineResponse)
def get_pipeline(pipeline_id: str, db: Session = Depends(get_db)):
    """Retrieves details for a single pipeline."""
    service = PipelineRegistryService(db)
    pipeline = service.get_pipeline(pipeline_id)
    return PipelineResponse.model_validate(pipeline)


@router.put("/{pipeline_id}/toggle", response_model=PipelineResponse)
def toggle_pipeline(
    pipeline_id: str,
    payload: PipelineToggleRequest,
    db: Session = Depends(get_db)
):
    """Enables/disables a pipeline or updates its configuration."""
    service = PipelineRegistryService(db)
    pipeline = service.toggle_pipeline(
        pipeline_id=pipeline_id,
        enabled=payload.enabled,
        configuration=payload.configuration
    )
    return PipelineResponse.model_validate(pipeline)
