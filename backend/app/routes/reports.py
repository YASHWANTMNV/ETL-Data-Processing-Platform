from typing import Optional, List
from pathlib import Path
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models.report import DataQualityReport
from app.models.log import TransformationLog
from app.models.run import PipelineRun
from app.schemas.report import DataQualityReportResponse, ReportListResponse, TransformationLogResponse

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("", response_model=ReportListResponse)
def list_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    dataset_id: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """Retrieves list of dataset data quality reports."""
    query = db.query(DataQualityReport)
    if dataset_id:
        query = query.filter(DataQualityReport.dataset_id == dataset_id)

    total = query.count()
    skip = (page - 1) * page_size
    reports = query.order_by(DataQualityReport.created_at.desc()).offset(skip).limit(page_size).all()

    items = []
    for r in reports:
        item = DataQualityReportResponse.model_validate(r)
        if r.dataset:
            item.dataset_name = r.dataset.dataset_name
        items.append(item)

    return ReportListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/{run_id}", response_model=DataQualityReportResponse)
def get_report_by_run(run_id: str, db: Session = Depends(get_db)):
    """Retrieves quality report summary for a specific execution run."""
    report = db.query(DataQualityReport).filter(DataQualityReport.run_id == run_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report for run '{run_id}' not found."
        )
    res = DataQualityReportResponse.model_validate(report)
    if report.dataset:
        res.dataset_name = report.dataset.dataset_name
    return res


@router.get("/{run_id}/download")
def download_json_report(run_id: str, db: Session = Depends(get_db)):
    """Downloads machine-readable JSON quality report."""
    report = db.query(DataQualityReport).filter(DataQualityReport.run_id == run_id).first()
    if not report or not report.report_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report file not found.")

    abs_path = Path(report.report_path)
    if not abs_path.is_absolute():
        abs_path = settings.get_abs_path(report.report_path)
    if not abs_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report file not on disk.")

    return FileResponse(
        path=abs_path,
        filename=abs_path.name,
        media_type="application/json"
    )


@router.get("/{run_id}/download/csv")
def download_csv_transformations(run_id: str, db: Session = Depends(get_db)):
    """Downloads CSV transformation audit log for a run."""
    run = db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found.")

    # Match CSV naming in data/reports/
    csv_filename = f"{run.dataset_id[:8]}_{run.id[:8]}_transformations.csv"
    csv_path = settings.reports_dir / csv_filename
    if not csv_path.exists():
        raise HTTPException(status_code=404, detail="Transformations CSV log file not found.")

    return FileResponse(
        path=csv_path,
        filename=csv_filename,
        media_type="text/csv"
    )


@router.get("/{run_id}/transformations", response_model=List[TransformationLogResponse])
def get_run_transformations(
    run_id: str,
    limit: int = Query(500, ge=1, le=5000),
    db: Session = Depends(get_db)
):
    """Retrieves transformation audit logs for a run."""
    logs = (
        db.query(TransformationLog)
        .filter(TransformationLog.run_id == run_id)
        .order_by(TransformationLog.created_at.asc())
        .limit(limit)
        .all()
    )
    return [TransformationLogResponse.model_validate(log) for log in logs]
