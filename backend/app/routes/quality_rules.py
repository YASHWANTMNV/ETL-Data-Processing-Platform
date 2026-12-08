from typing import Literal, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.quality_rules import (
    ExecuteQualityCheckRequest,
    ExecuteQualityCheckResponse,
    QualityRuleCreate,
    QualityRuleListResponse,
    QualityRuleResponse,
    QualityRuleResultListResponse,
    QualityRuleResultResponse,
    QualityRuleUpdate,
    RuleTypeLiteral,
    SeverityLiteral,
)
from app.services.quality_rules_engine import QualityRulesEngine

router = APIRouter(tags=["Data Quality Rules"])


@router.post("/quality-rules", response_model=QualityRuleResponse, status_code=201)
def create_quality_rule(
    payload: QualityRuleCreate,
    db: Session = Depends(get_db),
):
    """Create a dataset-scoped or global (dataset_id=null) data quality rule."""
    engine = QualityRulesEngine(db)
    try:
        return engine.create_rule(payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/quality-rules", response_model=QualityRuleListResponse)
def list_quality_rules(
    dataset_id: Optional[str] = Query(default=None),
    include_global: bool = Query(default=True),
    severity: Optional[SeverityLiteral] = Query(default=None),
    rule_type: Optional[RuleTypeLiteral] = Query(default=None),
    enabled: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List data quality rules with dataset scope, severity, type, enabled, and search filters."""
    engine = QualityRulesEngine(db)
    items, total = engine.list_rules(
        dataset_id=dataset_id,
        include_global=include_global,
        severity=severity,
        rule_type=rule_type,
        enabled=enabled,
        search=search,
        page=page,
        page_size=page_size,
    )
    return QualityRuleListResponse(
        rules=[QualityRuleResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/quality-rules/{rule_id}", response_model=QualityRuleResponse)
def get_quality_rule(rule_id: str, db: Session = Depends(get_db)):
    """Retrieve a single quality rule configuration by ID."""
    engine = QualityRulesEngine(db)
    try:
        return engine.get_rule(rule_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.put("/quality-rules/{rule_id}", response_model=QualityRuleResponse)
def update_quality_rule(
    rule_id: str,
    payload: QualityRuleUpdate,
    db: Session = Depends(get_db),
):
    """Update or toggle a data quality rule."""
    engine = QualityRulesEngine(db)
    try:
        return engine.update_rule(rule_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/quality-rules/{rule_id}")
def delete_quality_rule(rule_id: str, db: Session = Depends(get_db)):
    """Delete a quality rule and its associated historical execution results."""
    engine = QualityRulesEngine(db)
    try:
        engine.delete_rule(rule_id)
        return {"detail": "Quality rule deleted.", "rule_id": rule_id}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post(
    "/datasets/{dataset_id}/quality-check",
    response_model=ExecuteQualityCheckResponse,
)
def execute_quality_check(
    dataset_id: str,
    payload: Optional[ExecuteQualityCheckRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    """Execute applicable enabled data quality rules against a raw or processed dataset (read-only)."""
    req = payload or ExecuteQualityCheckRequest()
    engine = QualityRulesEngine(db)
    try:
        return engine.execute_quality_check(
            dataset_id=dataset_id,
            target_type=req.target_type,
            profile_id=req.profile_id,
            run_id=req.run_id,
            rule_ids=req.rule_ids,
            include_global_rules=req.include_global_rules,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get(
    "/datasets/{dataset_id}/quality-results",
    response_model=QualityRuleResultListResponse,
)
def list_dataset_quality_results(
    dataset_id: str,
    target_type: Optional[Literal["raw", "processed"]] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List historical rule execution results for a dataset."""
    engine = QualityRulesEngine(db)
    try:
        items, total, latest_assessment = engine.list_dataset_results(
            dataset_id=dataset_id,
            target_type=target_type,
            page=page,
            page_size=page_size,
        )
        return QualityRuleResultListResponse(
            results=items,
            total=total,
            page=page,
            page_size=page_size,
            latest_assessment=latest_assessment,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/quality-results/{result_id}", response_model=QualityRuleResultResponse)
def get_quality_rule_result(result_id: str, db: Session = Depends(get_db)):
    """Retrieve single quality rule execution result."""
    engine = QualityRulesEngine(db)
    try:
        return engine.get_result_detail(result_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/quality-results/{result_id}/failures")
def get_quality_result_failures(
    result_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    download: bool = Query(default=False),
    limit: int = Query(default=200, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    """Inspect failed record samples for a rule result or download failures as CSV/JSON."""
    engine = QualityRulesEngine(db)
    try:
        if format == "csv" or download:
            content, media_type, filename = engine.export_failures_bytes(result_id, export_format=format)
            return Response(
                content=content,
                media_type=media_type,
                headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )
        return engine.get_result_failures(result_id, limit=limit)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
