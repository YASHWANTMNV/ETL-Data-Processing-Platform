import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from sqlalchemy import String, Boolean, DateTime, ForeignKey, JSON, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class QualityRule(Base):
    __tablename__ = "quality_rules"
    __table_args__ = (
        Index("idx_qrules_dataset_enabled", "dataset_id", "enabled"),
    )

    rule_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=True,
    )
    rule_name: Mapped[str] = mapped_column(String(150), nullable=False)
    column_name: Mapped[str] = mapped_column(String(255), nullable=False)
    rule_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    rule_config: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    severity: Mapped[str] = mapped_column(String(20), default="WARNING", nullable=False, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    dataset: Mapped[Optional["Dataset"]] = relationship("Dataset", back_populates="quality_rules")
    results: Mapped[List["QualityRuleResult"]] = relationship(
        "QualityRuleResult",
        back_populates="rule",
        cascade="all, delete-orphan",
    )
