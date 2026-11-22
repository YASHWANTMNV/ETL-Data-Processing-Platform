from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, Any, List, Optional
import pandas as pd


@dataclass
class TransformationLogItem:
    column_name: str
    row_identifier: str
    original_value: Optional[str]
    corrected_value: Optional[str]
    transformation_reason: str


@dataclass
class QuarantinedRecordItem:
    original_record: Dict[str, Any]
    quarantine_reason: str


@dataclass
class PipelineResult:
    df: pd.DataFrame
    detected_count: int = 0
    modified_count: int = 0
    removed_count: int = 0
    flagged_count: int = 0
    execution_status: str = "success"  # success, failed, skipped
    error_message: Optional[str] = None
    execution_details: Dict[str, Any] = field(default_factory=dict)
    transformation_logs: List[TransformationLogItem] = field(default_factory=list)
    quarantined_records: List[QuarantinedRecordItem] = field(default_factory=list)
    logs_truncated: bool = False


class BasePipeline(ABC):
    """
    Abstract Base Class for all ETL pipelines.
    Every pipeline must be independently testable and return a structured PipelineResult.
    """

    MAX_LOGS_PER_PIPELINE: int = 5000  # Configurable audit limit to prevent memory blowup

    def __init__(self, pipeline_id: str, module_name: str, pipeline_name: str):
        self.pipeline_id = pipeline_id
        self.module_name = module_name
        self.pipeline_name = pipeline_name

    @abstractmethod
    def run(self, df: pd.DataFrame, config: Dict[str, Any] = None) -> PipelineResult:
        """Executes transformation on a copy of df and returns a PipelineResult."""
        pass
