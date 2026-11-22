import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, DateTime, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class TransformationLog(Base):
    __tablename__ = "transformation_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    run_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_runs.id", ondelete="CASCADE"), nullable=False)
    pipeline_id: Mapped[str] = mapped_column(String(36), ForeignKey("pipeline_registry.id", ondelete="CASCADE"), nullable=False)
    column_name: Mapped[str] = mapped_column(String(100), nullable=False)
    row_identifier: Mapped[str] = mapped_column(String(100), nullable=False)
    original_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    corrected_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    transformation_reason: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="transformation_logs")
    run: Mapped["PipelineRun"] = relationship("PipelineRun", back_populates="transformation_logs")
    pipeline: Mapped["PipelineRegistry"] = relationship("PipelineRegistry", back_populates="transformation_logs")
