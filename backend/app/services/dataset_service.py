import io
import csv
import uuid
import os
from pathlib import Path
from typing import Optional, Tuple
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.logging import logger
from app.db.models.dataset import Dataset
from app.db.models.dataset_schema import DatasetSchemaVersion
from app.repositories.dataset_repository import DatasetRepository
from app.services.storage_service import StorageService, storage_service, StorageConfigurationError


class DatasetService:
    def __init__(self, db: Session, storage: StorageService = storage_service):
        self.db = db
        self.repo = DatasetRepository(db)
        self.storage = storage

    def validate_csv_file(self, filename: str, file_size: int) -> None:
        """Validates file extension and size constraints."""
        if not filename.lower().endswith(".csv"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only CSV files (.csv) are supported."
            )
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        if file_size > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File size exceeds maximum allowed limit of {settings.MAX_UPLOAD_SIZE_MB}MB."
            )
        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty."
            )

    def extract_preview_schema(self, content_sample: bytes) -> Tuple[dict, str, int]:
        """
        Extracts delimiter, column names, and column count from a sample of the CSV content.
        Does not load the whole dataset into memory.
        """
        try:
            text_sample = content_sample.decode("utf-8", errors="replace")
        except Exception:
            text_sample = content_sample.decode("latin1", errors="replace")

        # Sniff delimiter
        try:
            sniffer = csv.Sniffer()
            dialect = sniffer.sniff(text_sample[:4096])
            delimiter = dialect.delimiter
        except Exception:
            delimiter = ","

        reader = csv.reader(io.StringIO(text_sample), delimiter=delimiter)
        try:
            header = next(reader)
        except StopIteration:
            raise HTTPException(status_code=400, detail="CSV file appears to have no readable rows.")

        clean_columns = [col.strip() if col.strip() else f"col_{i+1}" for i, col in enumerate(header)]
        
        # Build initial column definitions
        columns_def = []
        for col in clean_columns:
            columns_def.append({
                "name": col,
                "data_type": "string",  # PySpark will infer precise data types during ETL
                "nullable": True,
                "sample_values": []
            })

        schema_dict = {
            "columns": columns_def,
            "total_columns": len(clean_columns),
            "detected_delimiter": delimiter,
            "detected_encoding": "utf-8",
            "has_header": True
        }
        return schema_dict, delimiter, len(clean_columns)

    async def handle_upload(
        self,
        file: UploadFile,
        name: str,
        description: Optional[str] = None
    ) -> Dataset:
        """
        Handles dataset upload, validation, Supabase cloud storage, and metadata persistence.
        """
        # Read content
        content = await file.read()
        file_size = len(content)
        self.validate_csv_file(file.filename, file_size)

        dataset_id = str(uuid.uuid4())
        safe_table_name = Dataset.generate_safe_table_name(dataset_id)

        # Storage upload to Supabase (with resilient local fallback)
        raw_storage_path = self.storage.generate_storage_path(dataset_id, file.filename, category="original")
        if self.storage.is_configured:
            try:
                raw_storage_path = self.storage.upload_raw_file(
                    dataset_id=dataset_id,
                    filename=file.filename,
                    file_bytes=content,
                    content_type=file.content_type or "text/csv"
                )
            except Exception as e:
                logger.warning(
                    f"Supabase storage upload failed ({e}). Proceeding with staged local storage path."
                )

        # Infer initial header preview
        schema_dict, delimiter, col_count = self.extract_preview_schema(content[:8192])

        # Create Dataset model
        dataset = Dataset(
            id=dataset_id,
            name=name,
            description=description,
            original_filename=file.filename,
            file_size_bytes=file_size,
            raw_storage_path=raw_storage_path,
            status="uploaded",
            column_count=col_count,
            target_table_name=safe_table_name,
        )
        saved_dataset = self.repo.create(dataset)

        # Stage file locally for standalone pipeline processing
        try:
            staging_base = Path(__file__).resolve().parent.parent.parent / "staging" / dataset_id
            staging_base.mkdir(parents=True, exist_ok=True)
            staging_file = staging_base / file.filename
            with open(staging_file, "wb") as f:
                f.write(content)
        except Exception as e:
            logger.warning(f"Could not stage file locally: {e}")

        # Create initial schema version record
        schema_version = DatasetSchemaVersion(
            dataset_id=dataset_id,
            version_number=1,
            schema_definition=schema_dict,
            detected_delimiter=delimiter,
            detected_encoding="utf-8",
            has_header=True
        )
        self.repo.create_schema_version(schema_version)

        return saved_dataset
