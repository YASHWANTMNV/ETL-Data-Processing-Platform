import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from sqlalchemy import String, BigInteger, Integer, Float, DateTime, ForeignKey, JSON, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class QualityAssessment(Base):
    __tablename__ = "quality_assessments"

    assessment_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("dataset_profiles.profile_id", ondelete="SET NULL"),
        nullable=True,
    )
    target_type: Mapped[str] = mapped_column(String(20), default="raw", nullable=False)
    total_rules: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    successful_rules: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_execution_rules: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_records_evaluated: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    overall_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    assessment_status: Mapped[str] = mapped_column(String(40), default="NOT_ASSESSED", nullable=False)
    assessment_summary: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="quality_assessments")
    profile: Mapped[Optional["DatasetProfile"]] = relationship("DatasetProfile")
    rule_results: Mapped[List["QualityRuleResult"]] = relationship(
        "QualityRuleResult",
        back_populates="assessment",
    )


class QualityRuleResult(Base):
    __tablename__ = "quality_rule_results"

    result_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    rule_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("quality_rules.rule_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    dataset_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("dataset_profiles.profile_id", ondelete="SET NULL"),
        nullable=True,
    )
    run_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("pipeline_runs.id", ondelete="SET NULL"),
        nullable=True,
    )
    assessment_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("quality_assessments.assessment_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target_type: Mapped[str] = mapped_column(String(20), default="raw", nullable=False)
    total_evaluated: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    passed_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    pass_percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    failure_percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    execution_status: Mapped[str] = mapped_column(String(30), default="success", nullable=False)
    execution_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    failed_samples: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    execution_duration: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    executed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    # Relationships
    rule: Mapped["QualityRule"] = relationship("QualityRule", back_populates="results")
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="quality_rule_results")
    profile: Mapped[Optional["DatasetProfile"]] = relationship("DatasetProfile")
    run: Mapped[Optional["PipelineRun"]] = relationship("PipelineRun")
    assessment: Mapped[Optional["QualityAssessment"]] = relationship(
        "QualityAssessment",
        back_populates="rule_results",
    )
