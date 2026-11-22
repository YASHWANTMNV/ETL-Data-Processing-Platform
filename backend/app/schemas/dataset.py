from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict


class DatasetBase(BaseModel):
    dataset_name: str
    original_filename: str
    file_format: str
    row_count: Optional[int] = None
    column_count: Optional[int] = None


class DatasetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    dataset_name: str
    original_filename: str
    raw_file_path: str
    processed_file_path: Optional[str] = None
    file_format: str
    row_count: Optional[int] = None
    column_count: Optional[int] = None
    upload_timestamp: datetime
    processing_status: str


class DatasetListResponse(BaseModel):
    items: List[DatasetResponse]
    total: int
    page: int
    page_size: int
