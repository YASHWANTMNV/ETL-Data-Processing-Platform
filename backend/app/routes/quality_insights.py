from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.quality_score import (
    AssessmentComparisonResponse,
    QualityAssessmentResponse,
    QualityHistoryResponse,
    QualityInsightsResponse,
    QualityScoreResponse,
)
from app.services.quality_insights_service import QualityInsightsService
from app.services.quality_scoring_service import QualityScoringService

router = APIRouter(tags=["Quality Score & Insights"])


@router.get("/datasets/{dataset_id}/quality-score", response_model=QualityScoreResponse)
def get_dataset_quality_score(
    dataset_id: str,
    target_type: Optional[Literal["raw", "processed"]] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Get weighted quality score (0-100) or explicit NOT_ASSESSED/ASSESSMENT_ERROR state."""
    service = QualityScoringService(db)
    try:
        return service.get_dataset_quality_score(dataset_id, target_type=target_type)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/datasets/{dataset_id}/quality-history", response_model=QualityHistoryResponse)
def get_dataset_quality_history(
    dataset_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Get historical quality assessment timeline for trend charts."""
    service = QualityScoringService(db)
    try:
        return service.get_quality_history(dataset_id, limit=limit)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/quality-assessments/compare", response_model=AssessmentComparisonResponse)
def compare_quality_assessments(
    baseline_id: str = Query(...),
    comparison_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Compare two quality assessments (e.g., raw baseline vs post-ETL processed)."""
    service = QualityScoringService(db)
    try:
        return service.compare_assessments(baseline_id, comparison_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/quality-assessments/{assessment_id}", response_model=QualityAssessmentResponse)
def get_quality_assessment(assessment_id: str, db: Session = Depends(get_db)):
    """Retrieve a persisted quality assessment snapshot."""
    service = QualityScoringService(db)
    try:
        assessment = service.get_assessment_detail(assessment_id)
        return QualityAssessmentResponse.model_validate(assessment)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/datasets/{dataset_id}/quality-insights", response_model=QualityInsightsResponse)
def get_dataset_quality_insights(
    dataset_id: str,
    profile_id: Optional[str] = Query(default=None),
    assessment_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Generate deterministic insights and actionable recommendations from profiles and assessments."""
    service = QualityInsightsService(db)
    try:
        return service.generate_insights(
            dataset_id=dataset_id,
            profile_id=profile_id,
            assessment_id=assessment_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/datasets/{dataset_id}/quality-report")
def download_quality_report(
    dataset_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    db: Session = Depends(get_db),
):
    """Download aggregated Data Quality Intelligence Report as JSON or CSV."""
    service = QualityInsightsService(db)
    try:
        content, media_type, filename = service.export_quality_report_bytes(
            dataset_id=dataset_id, export_format=format
        )
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
