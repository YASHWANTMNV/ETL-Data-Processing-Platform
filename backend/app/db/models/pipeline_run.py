import uuid
from datetime import datetime
from typing import List, Optional
from sqlalchemy import String, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class PipelineRun(Base):
    __tablename__ = "pipeline_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id"), nullable=False, index=True)
    
    # Execution Tracking
    job_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    worker_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    airflow_dag_run_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # Deprecated legacy field
    
    # Status: queued -> running -> success / failed / cancelled
    status: Mapped[str] = mapped_column(
        String(50),
        default="queued",
        nullable=False,
        index=True
    )
    
    trigger_type: Mapped[str] = mapped_column(String(50), default="manual", nullable=False)
    
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    duration_seconds: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="pipeline_runs")
    job: Mapped[Optional["PipelineJob"]] = relationship("PipelineJob", back_populates="pipeline_run", uselist=False, cascade="all, delete-orphan")
    task_logs: Mapped[List["PipelineTaskLog"]] = relationship(
        "PipelineTaskLog", back_populates="pipeline_run", cascade="all, delete-orphan"
    )
    quality_reports: Mapped[List["DataQualityReport"]] = relationship(
        "DataQualityReport", back_populates="pipeline_run", cascade="all, delete-orphan"
    )
