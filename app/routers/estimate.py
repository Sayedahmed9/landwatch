"""Score a hypothetical project — the map view's "what would this site look like".

A project that has not started has none of the model's strongest signals: no stage
history, no litigation on file, nothing disbursed. Anything the officer leaves blank
gets a typical value, named in `assumed_inputs`, so a location alone still returns
something honest rather than nothing.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import _NullSession, get_db
from app.models import AuditLog
from app.schemas import NewProjectScoreRequest, NewProjectScoreResponse

router = APIRouter(prefix="/estimate", tags=["estimate"])

TYPICAL = {
    "area": 60.0,
    "paf_count": 133,
    "days_in_current_stage": 0.0,
    "expected_litigations": 1.0,
    "planned_compensation_pct": 58.0,
    "planned_rehabilitation_pct": 49.0,
}

ESTIMATE_DISCLAIMER = (
    "Estimate for a project with these characteristics — not a prediction about a "
    "real project, and not a commitment. The location is recorded but not used in "
    "scoring: the model has no location feature, so this says nothing about this "
    "district specifically."
)


@router.post("/new-project", response_model=NewProjectScoreResponse)
def score_new_project(payload: NewProjectScoreRequest, db: Session = Depends(get_db)):
    from app import model as trained_model
    from app.risk import STAGE_EXPECTED_DAYS, score_features

    stage = payload.current_stage
    expected = STAGE_EXPECTED_DAYS.get(stage, 90)

    supplied = payload.model_dump()
    assumed = []
    values = {}
    for key, fallback in TYPICAL.items():
        given = supplied.get(key)
        if given is None:
            values[key] = fallback
            assumed.append(key)
        else:
            values[key] = given

    if trained_model.is_available():
        features = {
            "paf_count": float(values["paf_count"]),
            "area": float(values["area"]),
            "open_litigations": float(values["expected_litigations"]),
            "resolved_litigations": 0.0,
            "compensation_pct": float(values["planned_compensation_pct"]),
            "rehabilitation_progress_pct": float(values["planned_rehabilitation_pct"]),
            "prior_stage_avg_days": 0.0,
            "days_in_current_stage": float(values["days_in_current_stage"]),
            "stage_overrun_ratio": round(values["days_in_current_stage"] / expected, 3)
            if expected
            else 0.0,
            "stage_index": float(list(STAGE_EXPECTED_DAYS).index(stage))
            if stage in STAGE_EXPECTED_DAYS
            else 0.0,
            "current_stage": stage,
        }
        prediction = trained_model.score_features_with_shap(features, stage, assumed)
    else:
        prediction = score_features(
            {
                "days_in_current_stage": values["days_in_current_stage"],
                "open_litigations": values["expected_litigations"],
                "compensation_pct": values["planned_compensation_pct"],
            },
            stage,
        )
        prediction["missing_inputs"] = assumed

    if not isinstance(db, _NullSession):
        try:
            db.add(
                AuditLog(
                    action="estimate_new_project",
                    entity_type="estimate",
                    entity_id=None,
                    details={"location": payload.location, "risk_class": prediction["risk_class"]},
                )
            )
            db.commit()
        except Exception:
            db.rollback()

    return NewProjectScoreResponse(
        prediction=prediction,
        inputs={**supplied, "resolved": values},
        assumed_inputs=assumed,
        disclaimer=ESTIMATE_DISCLAIMER,
    )
