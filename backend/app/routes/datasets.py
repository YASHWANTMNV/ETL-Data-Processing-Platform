from typing import Optional
from pathlib import Path
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.dataset_service import DatasetService
from app.schemas.dataset import DatasetResponse, DatasetListResponse

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.post("/upload", response_model=DatasetResponse, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(..., description="CSV or XLSX dataset file"),
    dataset_name: Optional[str] = Form(None, description="Display name for the dataset"),
    db: Session = Depends(get_db)
):
    """Uploads a CSV or Excel dataset, stores raw file in data/raw/, and registers metadata in MySQL."""
    service = DatasetService(db)
    dataset = await service.upload_dataset(file=file, dataset_name=dataset_name or file.filename)
    return DatasetResponse.model_validate(dataset)


@router.get("", response_model=DatasetListResponse)
def list_datasets(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    search: Optional[str] = Query(None, description="Search by name or filename"),
    status: Optional[str] = Query(None, description="Filter by status (uploaded, processing, completed, failed)"),
    db: Session = Depends(get_db)
):
    """Retrieves paginated list of uploaded datasets."""
    service = DatasetService(db)
    skip = (page - 1) * page_size
    items, total = service.list_datasets(skip=skip, limit=page_size, search=search, status_filter=status)
    return DatasetListResponse(
        items=[DatasetResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/{dataset_id}", response_model=DatasetResponse)
def get_dataset(dataset_id: str, db: Session = Depends(get_db)):
    """Retrieves metadata for a specific dataset."""
    service = DatasetService(db)
    dataset = service.get_dataset(dataset_id)
    return DatasetResponse.model_validate(dataset)


@router.get("/{dataset_id}/download/raw")
def download_raw_dataset(dataset_id: str, db: Session = Depends(get_db)):
    """Downloads the immutable original raw dataset file."""
    service = DatasetService(db)
    dataset = service.get_dataset(dataset_id)
    raw_path = service.get_raw_file_path(dataset_id)

    return FileResponse(
        path=raw_path,
        filename=dataset.original_filename,
        media_type="application/octet-stream"
    )


@router.get("/{dataset_id}/download/processed")
def download_processed_dataset(dataset_id: str, db: Session = Depends(get_db)):
    """Downloads the cleaned, successfully processed dataset."""
    service = DatasetService(db)
    dataset = service.get_dataset(dataset_id)
    proc_path = service.get_processed_file_path(dataset_id)

    download_name = f"cleaned_{Path(dataset.original_filename).stem}.csv"
    return FileResponse(
        path=proc_path,
        filename=download_name,
        media_type="text/csv"
    )
