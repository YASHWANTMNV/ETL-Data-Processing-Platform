from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.schemas.pipeline_run import PipelineRunResponse, PipelineRunListResponse
from app.repositories.pipeline_repository import PipelineRepository
from app.services.pipeline_service import PipelineService

router = APIRouter(prefix="/runs", tags=["Pipeline Runs"])


@router.get("", response_model=PipelineRunListResponse)
def list_pipeline_runs(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    dataset_id: Optional[str] = Query(None, description="Filter runs by dataset ID"),
    status: Optional[str] = Query(None, description="Filter runs by execution status"),
    db: Session = Depends(get_db)
):
    """Retrieves paginated pipeline execution runs across all datasets."""
    repo = PipelineRepository(db)
    skip = (page - 1) * page_size
    items, total = repo.list_runs(skip=skip, limit=page_size, dataset_id=dataset_id, status=status)
    return PipelineRunListResponse(
        items=[PipelineRunResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/{run_id}", response_model=PipelineRunResponse)
def get_pipeline_run(run_id: str, db: Session = Depends(get_db)):
    """Retrieves execution details, timings, and task-level logs for a specific run."""
    repo = PipelineRepository(db)
    run = repo.get_run_by_id(run_id)
    if not run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pipeline run with ID '{run_id}' not found."
        )
    return PipelineRunResponse.model_validate(run)


@router.post("/{run_id}/retry", response_model=PipelineRunResponse)
def retry_pipeline_run(run_id: str, db: Session = Depends(get_db)):
    """Retries a failed pipeline run by re-queueing its background job."""
    service = PipelineService(db)
    run = service.retry_run(run_id)
    return PipelineRunResponse.model_validate(run)
