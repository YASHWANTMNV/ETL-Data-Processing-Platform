from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


class ColumnDefinition(BaseModel):
    name: str
    data_type: str
    nullable: bool = True
    sample_values: List[Any] = []


class SchemaDefinition(BaseModel):
    columns: List[ColumnDefinition]
    total_columns: int
    detected_delimiter: str = ","
    detected_encoding: str = "utf-8"
    has_header: bool = True


class DatasetBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None


class DatasetCreate(DatasetBase):
    pass


class DatasetResponse(DatasetBase):
    id: str
    original_filename: str
    file_size_bytes: int
    raw_storage_path: str
    processed_storage_path: Optional[str] = None
    rejected_storage_path: Optional[str] = None
    status: str
    row_count: Optional[int] = None
    column_count: Optional[int] = None
    target_table_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DatasetListResponse(BaseModel):
    items: List[DatasetResponse]
    total: int
    page: int
    page_size: int


class DatasetSchemaResponse(BaseModel):
    dataset_id: str
    version_number: int
    schema_definition: Dict[str, Any]
    detected_delimiter: str
    detected_encoding: str
    has_header: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
