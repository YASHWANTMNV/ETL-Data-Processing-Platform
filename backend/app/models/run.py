import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from sqlalchemy import String, Float, DateTime, ForeignKey, Text, Integer, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class PipelineRun(Base):
    __tablename__ = "pipeline_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="queued", nullable=False)  # queued, running, completed, failed
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    execution_duration: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="runs")
    details: Mapped[List["PipelineRunDetail"]] = relationship("PipelineRunDetail", back_populates="run", cascade="all, delete-orphan")
    quality_reports: Mapped[List["DataQualityReport"]] = relationship("DataQualityReport", back_populates="run", cascade="all, delete-orphan")
    transformation_logs: Mapped[List["TransformationLog"]] = relationship("TransformationLog", back_populates="run", cascade="all, delete-orphan")
    quarantined_records: Mapped[List["QuarantinedRecord"]] = relationship("QuarantinedRecord", back_populates="run", cascade="all, delete-orphan")
    profiles: Mapped[List["DatasetProfile"]] = relationship("DatasetProfile", back_populates="run")


class PipelineRunDetail(Base):
    __tablename__ = "pipeline_run_details"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    run_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_runs.id", ondelete="CASCADE"), nullable=False)
    pipeline_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_registry.id", ondelete="CASCADE"), nullable=False)
    detected_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    modified_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    removed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    flagged_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    execution_status: Mapped[str] = mapped_column(String(50), default="success", nullable=False)  # success, failed, skipped
    execution_details: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)

    # Relationships
    run: Mapped["PipelineRun"] = relationship("PipelineRun", back_populates="details")
    pipeline: Mapped["PipelineRegistry"] = relationship("PipelineRegistry", back_populates="run_details")
