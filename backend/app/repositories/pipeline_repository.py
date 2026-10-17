from typing import List, Optional, Tuple
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.db.models.pipeline_run import PipelineRun
from app.db.models.task_log import PipelineTaskLog
from app.db.models.quality_report import DataQualityReport


class PipelineRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_run_by_id(self, run_id: str) -> Optional[PipelineRun]:
        stmt = select(PipelineRun).where(PipelineRun.id == run_id)
        return self.db.scalar(stmt)

    def list_runs(
        self,
        skip: int = 0,
        limit: int = 20,
        dataset_id: Optional[str] = None,
        status: Optional[str] = None
    ) -> Tuple[List[PipelineRun], int]:
        stmt = select(PipelineRun)
        count_stmt = select(func.count()).select_from(PipelineRun)

        if dataset_id:
            stmt = stmt.where(PipelineRun.dataset_id == dataset_id)
            count_stmt = count_stmt.where(PipelineRun.dataset_id == dataset_id)

        if status:
            stmt = stmt.where(PipelineRun.status == status)
            count_stmt = count_stmt.where(PipelineRun.status == status)

        total = self.db.scalar(count_stmt) or 0
        items = list(self.db.scalars(stmt.order_by(PipelineRun.created_at.desc()).offset(skip).limit(limit)).all())
        return items, total

    def create_run(self, run: PipelineRun) -> PipelineRun:
        self.db.add(run)
        self.db.commit()
        self.db.refresh(run)
        return run

    def update_run(self, run: PipelineRun) -> PipelineRun:
        self.db.commit()
        self.db.refresh(run)
        return run

    def add_task_log(self, task_log: PipelineTaskLog) -> PipelineTaskLog:
        self.db.add(task_log)
        self.db.commit()
        self.db.refresh(task_log)
        return task_log

    def get_latest_quality_report(self, dataset_id: str) -> Optional[DataQualityReport]:
        stmt = (
            select(DataQualityReport)
            .where(DataQualityReport.dataset_id == dataset_id)
            .order_by(DataQualityReport.created_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def create_quality_report(self, report: DataQualityReport) -> DataQualityReport:
        self.db.add(report)
        self.db.commit()
        self.db.refresh(report)
        return report
