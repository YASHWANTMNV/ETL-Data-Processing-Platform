from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.models.pipeline import PipelineRegistry
from app.pipelines.base import BasePipeline
from app.pipelines.missing_values import MissingValueHandler
from app.pipelines.duplicates import DuplicateDetector
from app.pipelines.data_types import DataTypeValidator
from app.pipelines.outliers import OutlierDetector
from app.pipelines.standardization import DataStandardization
from app.pipelines.validation import DataValidation


PIPELINE_MODULE_MAP = {
    "missing_values": MissingValueHandler,
    "duplicates": DuplicateDetector,
    "data_types": DataTypeValidator,
    "outliers": OutlierDetector,
    "standardization": DataStandardization,
    "validation": DataValidation,
}


class PipelineRegistryService:
    def __init__(self, db: Session):
        self.db = db

    def list_pipelines(self) -> List[PipelineRegistry]:
        """Returns all registered pipelines ordered by execution order."""
        return self.db.query(PipelineRegistry).order_by(PipelineRegistry.execution_order.asc()).all()

    def get_pipeline(self, pipeline_id: str) -> PipelineRegistry:
        """Retrieves a single pipeline by its ID."""
        pipeline = self.db.query(PipelineRegistry).filter(PipelineRegistry.id == pipeline_id).first()
        if not pipeline:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Pipeline with ID '{pipeline_id}' not found."
            )
        return pipeline

    def toggle_pipeline(
        self,
        pipeline_id: str,
        enabled: Optional[bool] = None,
        configuration: Optional[Dict[str, Any]] = None
    ) -> PipelineRegistry:
        """Toggles enabled status or updates configuration for a pipeline."""
        pipeline = self.get_pipeline(pipeline_id)
        if enabled is not None:
            pipeline.enabled = enabled
        if configuration is not None:
            pipeline.configuration = configuration

        self.db.commit()
        self.db.refresh(pipeline)
        return pipeline

    def get_enabled_pipelines(self) -> List[tuple[PipelineRegistry, BasePipeline]]:
        """Returns enabled pipelines paired with instantiated pipeline class instances."""
        db_pipelines = (
            self.db.query(PipelineRegistry)
            .filter(PipelineRegistry.enabled == True)  # noqa: E712
            .order_by(PipelineRegistry.execution_order.asc())
            .all()
        )

        result = []
        for reg in db_pipelines:
            cls = PIPELINE_MODULE_MAP.get(reg.module_name)
            if cls:
                pipeline_inst = cls()
                result.append((reg, pipeline_inst))

        return result
