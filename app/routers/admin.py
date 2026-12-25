import json
import os
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app import model as trained_model
from app.database import _NullSession, get_db, get_db_mode
from app.models import AuditLog, DataSource, Project, ProjectFlag

router = APIRouter(prefix="/admin", tags=["admin"])

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
METRICS_PATH = Path(os.getenv("MODEL_METRICS", str(_REPO_ROOT / "ml" / "artifacts" / "metrics.json")))


class FlagStatusUpdate(BaseModel):
    status: str = Field(pattern="^(open|resolved)$")


@router.get("/model")
def model_info():
    """Current model version, training date, DB mode, baselines, and evaluation metrics."""
    from app.stages import BASELINE_SOURCE, STAGE_EXPECTED_DAYS

    artifact = trained_model.load_artifact()
    db_mode = get_db_mode()
    if artifact is None:
        return {
            "status": "no_model",
            "model_version": "rule-based-placeholder-v0",
            "database_mode": db_mode,
            "trained_on": None,
            "stage_baselines": STAGE_EXPECTED_DAYS,
            "baseline_source": BASELINE_SOURCE,
            "note": "No compatible trained artifact found — the API is serving the interim rule. Run `python -m ml.train`.",
        }

    metrics = None
    if METRICS_PATH.exists():
        with open(METRICS_PATH, encoding="utf-8") as f:
            metrics = json.load(f)

    return {
        "status": "loaded",
        "model_version": artifact["model_version"],
        "model_name": artifact["model_name"],
        "database_mode": db_mode,
        "trained_at": artifact["trained_at"],
        "trained_on": artifact["trained_on"],
        "n_train": artifact["n_train"],
        "features": artifact["features"],
        "stage_baselines": STAGE_EXPECTED_DAYS,
        "baseline_source": BASELINE_SOURCE,
        "regression_metrics": artifact.get("regression_metrics"),
        "metrics": metrics,
        "disclaimer": (
            "Trained on SYNTHETIC data. These metrics show the pipeline works; they are "
            "not evidence of real-world accuracy (prd.md §8)."
        ),
    }


@router.get("/flags")
def list_all_flags(status: Optional[str] = None, db: Session = Depends(get_db)):
    """All officer review flags across projects (for the Alerts console)."""
    if isinstance(db, _NullSession):
        return []
    query = db.query(ProjectFlag).options(joinedload(ProjectFlag.project))
    if status in ("open", "resolved"):
        query = query.filter(ProjectFlag.status == status)
    rows = query.order_by(ProjectFlag.created_at.desc()).all()
    return [
        {
            "id": f.id,
            "project_id": f.project_id,
            "project_name": f.project.name if f.project else f"Project #{f.project_id}",
            "location": f.project.location if f.project else "",
            "current_stage": f.project.current_stage if f.project else "",
            "note": f.note,
            "status": f.status,
            "created_at": f.created_at.isoformat() if f.created_at else None,
        }
        for f in rows
    ]


@router.patch("/flags/{flag_id}")
def update_flag_status(flag_id: int, payload: FlagStatusUpdate, db: Session = Depends(get_db)):
    """Resolve or reopen an officer review flag."""
    if isinstance(db, _NullSession):
        raise HTTPException(status_code=503, detail="Database unavailable.")
    flag = db.query(ProjectFlag).filter(ProjectFlag.id == flag_id).first()
    if flag is None:
        raise HTTPException(status_code=404, detail=f"Flag {flag_id} not found")
    flag.status = payload.status
    db.add(
        AuditLog(
            action="update_flag_status",
            entity_type="flag",
            entity_id=flag_id,
            details={"project_id": flag.project_id, "status": payload.status},
        )
    )
    db.commit()
    db.refresh(flag)
    return {"id": flag.id, "project_id": flag.project_id, "status": flag.status, "note": flag.note}


@router.get("/audit")
def list_audit_logs(limit: int = 50, db: Session = Depends(get_db)):
    """Recent audit trail entries for reporting and governance review."""
    if isinstance(db, _NullSession):
        return []
    safe_limit = max(1, min(limit, 200))
    rows = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(safe_limit).all()
    return [
        {
            "id": a.id,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "details": a.details,
            "timestamp": a.timestamp.isoformat() if a.timestamp else None,
        }
        for a in rows
    ]


@router.get("/data-sources")
def list_data_sources(db: Session = Depends(get_db)):
    """Registered data sources and coverage notes (datasources.md)."""
    if isinstance(db, _NullSession):
        return []
    rows = db.query(DataSource).order_by(DataSource.id.asc()).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "type": s.type,
            "last_validated_at": s.last_validated_at.isoformat() if s.last_validated_at else None,
            "coverage_notes": s.coverage_notes,
        }
        for s in rows
    ]
