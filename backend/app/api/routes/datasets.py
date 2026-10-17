from typing import Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.schemas.dataset import DatasetResponse, DatasetListResponse, DatasetSchemaResponse
from app.schemas.pipeline_run import PipelineRunResponse, PipelineRunCreate
from app.schemas.quality_report import QualityReportResponse
from app.repositories.dataset_repository import DatasetRepository
from app.repositories.pipeline_repository import PipelineRepository
from app.services.dataset_service import DatasetService
from app.services.pipeline_service import PipelineService

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.get("", response_model=DatasetListResponse)
def list_datasets(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status: Optional[str] = Query(None, description="Filter by dataset status"),
    search: Optional[str] = Query(None, description="Search by name or filename"),
    db: Session = Depends(get_db)
):
    """Retrieves a paginated list of datasets registered in the platform."""
    repo = DatasetRepository(db)
    skip = (page - 1) * page_size
    items, total = repo.list_datasets(skip=skip, limit=page_size, status=status, search=search)
    return DatasetListResponse(
        items=[DatasetResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size
    )


@router.post("/upload", response_model=DatasetResponse, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(..., description="CSV dataset file"),
    name: str = Form(..., min_length=1, max_length=255, description="Dataset display name"),
    description: Optional[str] = Form(None, description="Optional dataset description"),
    db: Session = Depends(get_db)
):
    """
    Uploads a new generic CSV dataset, verifies constraints, stores raw file in Supabase,
    infers initial schema preview, and registers metadata in MySQL.
    """
    service = DatasetService(db)
    dataset = await service.handle_upload(file=file, name=name, description=description)
    return DatasetResponse.model_validate(dataset)


@router.get("/{dataset_id}", response_model=DatasetResponse)
def get_dataset(dataset_id: str, db: Session = Depends(get_db)):
    """Retrieves detailed metadata for a specific dataset."""
    repo = DatasetRepository(db)
    dataset = repo.get_by_id(dataset_id)
    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset with ID '{dataset_id}' not found."
        )
    return DatasetResponse.model_validate(dataset)


@router.get("/{dataset_id}/schema", response_model=DatasetSchemaResponse)
def get_dataset_schema(dataset_id: str, db: Session = Depends(get_db)):
    """Retrieves the inferred column schema for a dataset."""
    repo = DatasetRepository(db)
    dataset = repo.get_by_id(dataset_id)
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    schema = repo.get_latest_schema(dataset_id)
    if not schema:
        raise HTTPException(
            status_code=404,
            detail="Schema has not been inferred yet for this dataset."
        )
    return DatasetSchemaResponse.model_validate(schema)


@router.get("/{dataset_id}/quality", response_model=QualityReportResponse)
def get_dataset_quality(dataset_id: str, db: Session = Depends(get_db)):
    """
    Retrieves data quality metrics and validation profile for a dataset.
    Returns 404 with explicit message if quality profiling has not run yet.
    """
    dataset_repo = DatasetRepository(db)
    pipeline_repo = PipelineRepository(db)
    
    dataset = dataset_repo.get_by_id(dataset_id)
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    report = pipeline_repo.get_latest_quality_report(dataset_id)
    if not report:
        raise HTTPException(
            status_code=404,
            detail="Data quality report not generated yet. Trigger an ETL pipeline run to profile this dataset."
        )
    return QualityReportResponse.model_validate(report)


@router.post("/{dataset_id}/runs", response_model=PipelineRunResponse, status_code=status.HTTP_201_CREATED)
async def trigger_dataset_pipeline(
    dataset_id: str,
    payload: Optional[PipelineRunCreate] = None,
    db: Session = Depends(get_db)
):
    """
    Triggers an Apache Airflow ETL pipeline execution for the specified dataset.
    If Airflow is not configured, registers the run with explicit unavailable/queued status.
    """
    service = PipelineService(db)
    trigger_type = payload.trigger_type if payload else "manual"
    run = await service.trigger_run(dataset_id=dataset_id, trigger_type=trigger_type)
    return PipelineRunResponse.model_validate(run)
