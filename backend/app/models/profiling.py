import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from sqlalchemy import String, BigInteger, Integer, Float, Boolean, DateTime, ForeignKey, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class DatasetProfile(Base):
    __tablename__ = "dataset_profiles"

    profile_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    run_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("pipeline_runs.id", ondelete="SET NULL"), nullable=True)
    profile_type: Mapped[str] = mapped_column(String(20), default="raw", nullable=False, index=True)  # raw or processed
    source_file_size: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    total_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    total_columns: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_nulls: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    missing_percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    duplicate_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    empty_columns_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    constant_columns_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sampled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sampling_methodology: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    profile_summary: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="profiles")
    run: Mapped[Optional["PipelineRun"]] = relationship("PipelineRun", back_populates="profiles")
    column_profiles: Mapped[List["ColumnProfile"]] = relationship(
        "ColumnProfile",
        back_populates="profile",
        cascade="all, delete-orphan",
    )


class ColumnProfile(Base):
    __tablename__ = "column_profiles"
    __table_args__ = (
        UniqueConstraint("profile_id", "column_name", name="uq_profile_column"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    profile_id: Mapped[str] = mapped_column(String(36), ForeignKey("dataset_profiles.profile_id", ondelete="CASCADE"), nullable=False, index=True)
    column_name: Mapped[str] = mapped_column(String(255), nullable=False)
    inferred_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    null_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    null_percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    unique_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    unique_percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    empty_string_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    min_value: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    max_value: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mean_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    median_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    std_deviation: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    q1_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    q3_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_constant: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    additional_stats: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)

    # Relationships
    profile: Mapped["DatasetProfile"] = relationship("DatasetProfile", back_populates="column_profiles")
