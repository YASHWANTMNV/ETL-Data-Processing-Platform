from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.run import PipelineRun, PipelineRunDetail
from app.services.etl_engine import ETLEngine
from app.schemas.run import PipelineRunResponse, PipelineRunDetailResponse, PipelineRunListResponse

router = APIRouter(tags=["Execution"])


def _serialize_run(run: PipelineRun) -> PipelineRunResponse:
    details_res = []
    for d in run.details:
        p_name = d.pipeline.pipeline_name if d.pipeline else None
        details_res.append(
            PipelineRunDetailResponse(
                id=d.id,
                run_id=d.run_id,
                pipeline_id=d.pipeline_id,
                pipeline_name=p_name,
                detected_count=d.detected_count,
                modified_count=d.modified_count,
                removed_count=d.removed_count,
                flagged_count=d.flagged_count,
                execution_status=d.execution_status,
                execution_details=d.execution_details,
            )
        )
    return PipelineRunResponse(
        id=run.id,
        dataset_id=run.dataset_id,
        dataset_name=run.dataset.dataset_name if run.dataset else None,
        status=run.status,
        started_at=run.started_at,
        completed_at=run.completed_at,
        execution_duration=run.execution_duration,
        error_message=run.error_message,
        details=details_res,
    )


@router.post("/datasets/{dataset_id}/process", response_model=PipelineRunResponse)
def process_dataset(dataset_id: str, db: Session = Depends(get_db)):
    """Triggers end-to-end ETL pipeline processing for a dataset."""
    engine = ETLEngine(db)
    try:
        run = engine.execute_pipeline_for_dataset(dataset_id)
        return _serialize_run(run)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"ETL Execution failed: {str(exc)}"
        )


@router.get("/runs", response_model=PipelineRunListResponse)
def list_pipeline_runs(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status: Optional[str] = Query(None, description="Filter by status"),
    db: Session = Depends(get_db)
):
    """Retrieves paginated pipeline execution runs across all datasets."""
    query = db.query(PipelineRun)
    if status:
        query = query.filter(PipelineRun.status == status)

    total = query.count()
    skip = (page - 1) * page_size
    runs = query.order_by(PipelineRun.started_at.desc()).offset(skip).limit(page_size).all()

    return PipelineRunListResponse(
        items=[_serialize_run(r) for r in runs],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/runs/{run_id}", response_model=PipelineRunResponse)
def get_pipeline_run(run_id: str, db: Session = Depends(get_db)):
    """Retrieves full details for a specific pipeline execution run."""
    run = db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Run '{run_id}' not found.")
    return _serialize_run(run)


@router.get("/datasets/{dataset_id}/runs", response_model=PipelineRunListResponse)
def list_dataset_runs(
    dataset_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """Retrieves execution runs for a specific dataset."""
    query = db.query(PipelineRun).filter(PipelineRun.dataset_id == dataset_id)
    total = query.count()
    skip = (page - 1) * page_size
    runs = query.order_by(PipelineRun.started_at.desc()).offset(skip).limit(page_size).all()

    return PipelineRunListResponse(
        items=[_serialize_run(r) for r in runs],
        total=total,
        page=page,
        page_size=page_size
    )
