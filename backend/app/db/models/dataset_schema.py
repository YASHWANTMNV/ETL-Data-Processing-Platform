import uuid
from datetime import datetime
from typing import Optional, Dict, Any
from sqlalchemy import String, Integer, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class DatasetSchemaVersion(Base):
    __tablename__ = "dataset_schema_versions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id"), nullable=False, index=True)
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    
    # Inferred schema definition: list of {name: str, data_type: str, nullable: bool, sample_values: list}
    schema_definition: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    
    detected_delimiter: Mapped[str] = mapped_column(String(10), default=",", nullable=False)
    detected_encoding: Mapped[str] = mapped_column(String(30), default="utf-8", nullable=False)
    has_header: Mapped[bool] = mapped_column(default=True, nullable=False)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    dataset: Mapped["Dataset"] = relationship("Dataset", back_populates="schema_versions")
