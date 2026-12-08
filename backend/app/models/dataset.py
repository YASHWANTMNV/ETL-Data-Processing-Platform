import uuid
from datetime import datetime
from typing import List, Optional
from sqlalchemy import String, BigInteger, Integer, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_name: Mapped[str] = mapped_column(String(255), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    raw_file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    processed_file_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    file_format: Mapped[str] = mapped_column(String(20), nullable=False)  # csv, xlsx
    row_count: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    column_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    upload_timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    processing_status: Mapped[str] = mapped_column(String(50), default="uploaded", nullable=False)

    # Relationships
    runs: Mapped[List["PipelineRun"]] = relationship("PipelineRun", back_populates="dataset", cascade="all, delete-orphan")
    quality_reports: Mapped[List["DataQualityReport"]] = relationship("DataQualityReport", back_populates="dataset", cascade="all, delete-orphan")
    transformation_logs: Mapped[List["TransformationLog"]] = relationship("TransformationLog", back_populates="dataset", cascade="all, delete-orphan")
    quarantined_records: Mapped[List["QuarantinedRecord"]] = relationship("QuarantinedRecord", back_populates="dataset", cascade="all, delete-orphan")
    profiles: Mapped[List["DatasetProfile"]] = relationship("DatasetProfile", back_populates="dataset", cascade="all, delete-orphan")
    quality_rules: Mapped[List["QualityRule"]] = relationship("QualityRule", back_populates="dataset", cascade="all, delete-orphan")
    quality_rule_results: Mapped[List["QualityRuleResult"]] = relationship("QualityRuleResult", back_populates="dataset", cascade="all, delete-orphan")
    quality_assessments: Mapped[List["QualityAssessment"]] = relationship("QualityAssessment", back_populates="dataset", cascade="all, delete-orphan")
