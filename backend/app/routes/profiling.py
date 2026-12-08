from typing import Literal, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.profiling import (
    ColumnProfileListResponse,
    ColumnProfileResponse,
    DatasetProfileDetailResponse,
    DatasetProfileListResponse,
    DatasetProfileResponse,
    ProfileCompareRequest,
    ProfileComparisonResponse,
    ProfileGenerateRequest,
)
from app.services.profiling_engine import ProfilingEngine

router = APIRouter(tags=["Data Profiling"])


@router.post(
    "/datasets/{dataset_id}/profile",
    response_model=DatasetProfileDetailResponse,
    status_code=201,
)
def generate_dataset_profile(
    dataset_id: str,
    payload: Optional[ProfileGenerateRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    """Generate and persist a comprehensive data profile for a dataset (raw or processed)."""
    req = payload or ProfileGenerateRequest()
    engine = ProfilingEngine(db)
    try:
        return engine.generate_profile(
            dataset_id=dataset_id,
            profile_type=req.profile_type,
            run_id=req.run_id,
        )
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get(
    "/datasets/{dataset_id}/profiles",
    response_model=DatasetProfileListResponse,
)
def list_dataset_profiles(
    dataset_id: str,
    profile_type: Optional[Literal["raw", "processed"]] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List historical data profiles generated for a dataset."""
    engine = ProfilingEngine(db)
    try:
        items, total = engine.list_dataset_profiles(
            dataset_id=dataset_id,
            profile_type=profile_type,
            page=page,
            page_size=page_size,
        )
        return DatasetProfileListResponse(
            profiles=[DatasetProfileResponse.model_validate(item) for item in items],
            total=total,
            page=page,
            page_size=page_size,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/profiles/compare", response_model=ProfileComparisonResponse)
def compare_profiles(
    payload: ProfileCompareRequest,
    db: Session = Depends(get_db),
):
    """Compare two dataset profiles (e.g., raw baseline vs. processed output)."""
    engine = ProfilingEngine(db)
    try:
        return engine.compare_profiles(
            baseline_profile_id=payload.baseline_profile_id,
            comparison_profile_id=payload.comparison_profile_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/profiles/{profile_id}", response_model=DatasetProfileDetailResponse)
def get_profile(profile_id: str, db: Session = Depends(get_db)):
    """Fetch complete metadata and column-level profile breakdown for a profile ID."""
    engine = ProfilingEngine(db)
    try:
        return engine.get_profile_detail(profile_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/profiles/{profile_id}/columns", response_model=ColumnProfileListResponse)
def get_profile_columns(
    profile_id: str,
    inferred_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """List column-level profiling records for a given profile, with optional type/search filters."""
    engine = ProfilingEngine(db)
    try:
        columns = engine.get_profile_columns(
            profile_id=profile_id,
            inferred_type=inferred_type,
            search=search,
        )
        return ColumnProfileListResponse(
            profile_id=profile_id,
            columns=[ColumnProfileResponse.model_validate(c) for c in columns],
            total=len(columns),
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/profiles/{profile_id}/download")
def download_profile(
    profile_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    db: Session = Depends(get_db),
):
    """Download a generated profile report as JSON or CSV."""
    engine = ProfilingEngine(db)
    try:
        content, media_type, filename = engine.export_profile_bytes(profile_id, export_format=format)
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
