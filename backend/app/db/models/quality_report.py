import uuid
from datetime import datetime
from typing import Optional, Dict, Any
from sqlalchemy import String, BigInteger, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class DataQualityReport(Base):
    __tablename__ = "data_quality_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id"), nullable=False, index=True)
    run_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("pipeline_runs.id"), nullable=True, index=True)
    
    total_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    valid_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    rejected_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    duplicate_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    missing_values_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    
    # Detailed metrics
    column_statistics: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    validation_rules_applied: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="quality_reports")
    pipeline_run: Mapped[Optional["PipelineRun"]] = relationship("PipelineRun", back_populates="quality_reports")
