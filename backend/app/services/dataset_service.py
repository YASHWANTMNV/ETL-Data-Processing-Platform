import uuid
from pathlib import Path
from typing import Optional, Tuple, List
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.config import settings
from app.models.dataset import Dataset
from app.utils.file_utils import (
    sanitize_filename,
    is_allowed_file,
    get_file_format,
    read_dataset_into_df,
)


class DatasetService:
    def __init__(self, db: Session):
        self.db = db

    async def upload_dataset(
        self,
        file: UploadFile,
        dataset_name: str
    ) -> Dataset:
        """
        Validates uploaded CSV/XLSX file, stores raw file in data/raw/,
        extracts row/column counts, and registers dataset in MySQL.
        """
        if not file.filename:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No filename provided.")

        if not is_allowed_file(file.filename):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file format. Allowed formats: {', '.join(settings.ALLOWED_EXTENSIONS)}"
            )

        # Read content and validate size
        content = await file.read()
        file_size = len(content)
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

        if file_size == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
        if file_size > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB}MB."
            )

        # Generate unique ID and safe path
        dataset_id = str(uuid.uuid4())
        safe_fname = sanitize_filename(file.filename)
        storage_filename = f"{dataset_id[:8]}_{safe_fname}"
        raw_destination = settings.raw_dir / storage_filename

        # Write to dedicated raw storage
        raw_destination.write_bytes(content)

        # Profile dataset dimensions safely
        try:
            df = read_dataset_into_df(raw_destination)
            row_count = int(len(df))
            column_count = int(len(df.columns))
        except Exception as exc:
            # If parsing fails, remove raw file and raise
            if raw_destination.exists():
                raw_destination.unlink()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not parse uploaded dataset: {str(exc)}"
            )

        file_format = get_file_format(file.filename)

        # Register in MySQL
        rel_raw_path = str(raw_destination)
        try:
            rel_raw_path = str(raw_destination.relative_to(settings.get_abs_path(".")))
        except (ValueError, Exception):
            pass

        dataset = Dataset(
            id=dataset_id,
            dataset_name=dataset_name or safe_fname,
            original_filename=file.filename,
            raw_file_path=rel_raw_path,
            processed_file_path=None,
            file_format=file_format,
            row_count=row_count,
            column_count=column_count,
            processing_status="uploaded",
        )

        self.db.add(dataset)
        self.db.commit()
        self.db.refresh(dataset)
        return dataset

    def list_datasets(
        self,
        skip: int = 0,
        limit: int = 20,
        search: Optional[str] = None,
        status_filter: Optional[str] = None
    ) -> Tuple[List[Dataset], int]:
        """Retrieves paginated datasets with optional search and status filtering."""
        query = self.db.query(Dataset)

        if search:
            pattern = f"%{search}%"
            query = query.filter(
                or_(Dataset.dataset_name.like(pattern), Dataset.original_filename.like(pattern))
            )
        if status_filter:
            query = query.filter(Dataset.processing_status == status_filter)

        total = query.count()
        items = query.order_by(Dataset.upload_timestamp.desc()).offset(skip).limit(limit).all()
        return items, total

    def get_dataset(self, dataset_id: str) -> Dataset:
        """Retrieves a dataset by ID or raises 404."""
        dataset = self.db.query(Dataset).filter(Dataset.id == dataset_id).first()
        if not dataset:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dataset with ID '{dataset_id}' not found."
            )
        return dataset

    def get_raw_file_path(self, dataset_id: str) -> Path:
        """Returns the absolute path to the raw dataset file."""
        dataset = self.get_dataset(dataset_id)
        raw_path = Path(dataset.raw_file_path)
        if not raw_path.is_absolute():
            raw_path = settings.get_abs_path(dataset.raw_file_path)
        if not raw_path.exists():
            raise HTTPException(status_code=404, detail="Raw dataset file not found on disk.")
        return raw_path

    def get_processed_file_path(self, dataset_id: str) -> Path:
        """Returns the absolute path to the processed dataset file."""
        dataset = self.get_dataset(dataset_id)
        if not dataset.processed_file_path:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Dataset has not been successfully processed yet."
            )
        proc_path = Path(dataset.processed_file_path)
        if not proc_path.is_absolute():
            proc_path = settings.get_abs_path(dataset.processed_file_path)
        if not proc_path.exists():
            raise HTTPException(status_code=404, detail="Processed dataset file not found on disk.")
        return proc_path
