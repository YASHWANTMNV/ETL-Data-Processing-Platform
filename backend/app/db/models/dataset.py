import uuid
from datetime import datetime
from typing import List, Optional
from sqlalchemy import String, BigInteger, Integer, DateTime, Text, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    
    # Supabase storage paths
    raw_storage_path: Mapped[str] = mapped_column(String(500), nullable=False)
    processed_storage_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    rejected_storage_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    
    # Status progression: uploaded -> validating -> processing -> completed / failed
    status: Mapped[str] = mapped_column(
        String(50),
        default="uploaded",
        nullable=False,
        index=True
    )
    
    # Profile & metadata
    row_count: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    column_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    
    # Safe standardized analytical warehouse table name (e.g. wh_ds_a1b2c3d4)
    target_table_name: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, unique=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    # Relationships
    schema_versions: Mapped[List["DatasetSchemaVersion"]] = relationship(
        "DatasetSchemaVersion", back_populates="dataset", cascade="all, delete-orphan"
    )
    pipeline_runs: Mapped[List["PipelineRun"]] = relationship(
        "PipelineRun", back_populates="dataset", cascade="all, delete-orphan"
    )
    quality_reports: Mapped[List["DataQualityReport"]] = relationship(
        "DataQualityReport", back_populates="dataset", cascade="all, delete-orphan"
    )

    @staticmethod
    def generate_safe_table_name(dataset_id: str) -> str:
        """
        Generates a deterministic, injection-safe SQL table identifier
        for the dataset in the Supabase PostgreSQL warehouse.
        """
        clean_id = dataset_id.replace("-", "").lower()[:20]
        return f"wh_ds_{clean_id}"
