import uuid
from datetime import datetime
from typing import Optional, Dict, Any
from sqlalchemy import String, BigInteger, Integer, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class DataQualityReport(Base):
    __tablename__ = "data_quality_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    run_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_runs.id", ondelete="CASCADE"), nullable=False)
    original_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    final_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    original_columns: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    final_columns: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    missing_values_detected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duplicates_detected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    invalid_values_detected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    outliers_detected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quality_summary: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    report_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="quality_reports")
    run: Mapped["PipelineRun"] = relationship("PipelineRun", back_populates="quality_reports")
