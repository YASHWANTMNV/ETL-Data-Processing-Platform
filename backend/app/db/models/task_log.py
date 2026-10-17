import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, BigInteger, DateTime, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class PipelineTaskLog(Base):
    __tablename__ = "pipeline_task_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    run_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_runs.id"), nullable=False, index=True)
    task_name: Mapped[str] = mapped_column(String(100), nullable=False)
    
    # Task status: pending -> running -> success / failed / skipped
    status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)
    
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    
    records_processed: Mapped[Optional[int]] = mapped_column(BigInteger, default=0, nullable=True)
    records_rejected: Mapped[Optional[int]] = mapped_column(BigInteger, default=0, nullable=True)
    
    log_excerpt: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    pipeline_run: Mapped["PipelineRun"] = relationship("PipelineRun", back_populates="task_logs")
