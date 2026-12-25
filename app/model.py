"""Load the trained model and serve predictions with SHAP explanations.

Falls back to the rule in app/risk.py when no artifact is present or when a saved
artifact cannot be unpickled under the installed scikit-learn version.
"""
import logging
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.factor_config import phrase_for, recommend

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_PATH = Path(os.getenv("MODEL_ARTIFACT", str(_REPO_ROOT / "ml" / "artifacts" / "model.joblib")))

from app.stages import STAGE_EXPECTED_DAYS, STAGE_SEQUENCE  # noqa: F401

_artifact = None
_load_attempted = False


def load_artifact():
    """Load once, lazily. Returns None when no compatible model artifact is available."""
    global _artifact, _load_attempted
    if _load_attempted:
        return _artifact
    _load_attempted = True
    if not ARTIFACT_PATH.exists():
        logger.warning("No trained model artifact found at %s — using interim rule.", ARTIFACT_PATH)
        return None
    try:
        _artifact = joblib.load(ARTIFACT_PATH)
        logger.info("Loaded model artifact %s from %s.", _artifact.get("model_version"), ARTIFACT_PATH)
    except Exception as exc:
        logger.warning(
            "Failed to load model artifact %s (%s) — falling back to interim rule. Run `python -m ml.train` to rebuild.",
            ARTIFACT_PATH,
            exc,
        )
        _artifact = None
    return _artifact


def is_available() -> bool:
    return load_artifact() is not None


def extract_features(project) -> dict:
    """Build the model's feature row from a Project ORM object.

    Must produce exactly the columns ml/train.py trained on.
    """
    from app.risk import (
        NEUTRAL_COMPENSATION_PCT,
        NEUTRAL_REHABILITATION_PCT,
        _ensure_utc,
        days_in_current_stage,
        latest_compensation_pct,
        open_litigation_count,
    )

    stage = project.current_stage
    stage_index = STAGE_SEQUENCE.index(stage) if stage in STAGE_SEQUENCE else 0
    days = days_in_current_stage(project)
    expected = STAGE_EXPECTED_DAYS.get(stage, 90)

    closed = [s for s in project.stage_history if s.exited_at is not None]
    prior_avg = (
        sum(max((_ensure_utc(s.exited_at) - _ensure_utc(s.entered_at)).days, 0) for s in closed)
        / len(closed)
        if closed
        else 0.0
    )

    compensation = latest_compensation_pct(project)
    return {
        "paf_count": float(project.paf_count or 0),
        "area": float(project.area or 0),
        "open_litigations": float(open_litigation_count(project)),
        "resolved_litigations": float(
            sum(1 for lit in project.litigations if lit.status != "pending")
        ),
        "compensation_pct": float(NEUTRAL_COMPENSATION_PCT if compensation is None else compensation),
        "days_in_current_stage": float(days),
        "prior_stage_avg_days": float(round(prior_avg, 1)),
        "stage_overrun_ratio": float(round(days / expected, 3)) if expected else 0.0,
        "rehabilitation_progress_pct": float(
            NEUTRAL_REHABILITATION_PCT
            if getattr(project, "rehabilitation_progress_pct", None) is None
            else project.rehabilitation_progress_pct
        ),
        "stage_index": float(stage_index),
        "current_stage": stage,
    }


def _risk_class(probability: float) -> str:
    if probability < 0.25:
        return "Low"
    if probability < 0.50:
        return "Medium"
    if probability < 0.75:
        return "High"
    return "Critical"


def _collapse_shap(shap_row, encoded_names, features: dict) -> dict[str, float]:
    """Map encoded feature contributions back to the original columns.

    One-hot columns for the same source feature are summed, so the officer sees
    "current stage" once rather than six near-zero dummies.
    """
    totals: dict[str, float] = {}
    for name, value in zip(encoded_names, shap_row):
        bare = name.split("__", 1)[-1]
        source = next((f for f in features if bare == f or bare.startswith(f + "_")), bare)
        totals[source] = totals.get(source, 0.0) + float(value)
    return totals


def predict_delay_days(artifact, row) -> dict | None:
    """Predicted overrun in days, as a range. A point estimate to the day from a
    model trained on synthetic data is the least defensible number we could show."""
    regressors = artifact.get("regressors")
    if not regressors:
        return None
    lower = max(float(regressors["lower"].predict(row)[0]), 0.0)
    median = max(float(regressors["median"].predict(row)[0]), 0.0)
    upper = max(float(regressors["upper"].predict(row)[0]), 0.0)
    lower, median, upper = sorted([lower, median, upper])
    metrics = artifact.get("regression_metrics", {})
    return {
        "lower_days": int(round(lower)),
        "median_days": int(round(median)),
        "upper_days": int(round(upper)),
        "mae_days": metrics.get("mae_days"),
        "interval_coverage": metrics.get("interval_coverage"),
    }


def score_features_with_shap(
    features: dict,
    stage: str,
    missing: list[str] | None = None,
) -> dict:
    """Run the loaded ML pipeline + SHAP explainer + delay regressor on one feature dict."""
    artifact = load_artifact()
    if artifact is None:
        raise RuntimeError("No trained model artifact — run `python -m ml.train`")

    row = pd.DataFrame([features])[artifact["features"]]
    pipeline = artifact["pipeline"]
    # Clamped so the card can never read 100%. The model is trained on synthetic data;
    # displaying certainty would be the least defensible thing on the screen.
    probability = min(float(pipeline.predict_proba(row)[0, 1]), 0.99)

    # The deployed pipeline is the calibration wrapper; SHAP explains the estimator
    # underneath it. The calibrator only rescales the output, so the attributions hold.
    shap_pipeline = artifact.get("shap_pipeline", pipeline)
    prep = shap_pipeline.named_steps["prep"]
    transformed = prep.transform(row)
    shap_values = artifact["explainer"](transformed)
    values = np.asarray(shap_values.values)[0]
    if values.ndim > 1:
        values = values[:, -1]

    totals = _collapse_shap(values, artifact["feature_names_out"], features)

    factors = []
    for name, contribution in totals.items():
        raw = features.get(name, 0)
        numeric = float(raw) if isinstance(raw, (int, float)) else 0.0
        factors.append({
            "feature": name,
            "value": numeric,
            "contribution": round(float(contribution), 4),
            "explanation": phrase_for(name, numeric, stage),
        })

    factors.sort(key=lambda f: abs(f["contribution"]), reverse=True)
    risk_class = _risk_class(probability)
    top_factors = factors[:6]
    return {
        "risk_class": risk_class,
        "probability": round(probability, 4),
        "factors": top_factors,
        "model_version": artifact["model_version"],
        "is_mock_prediction": False,
        "missing_inputs": list(missing or []),
        "recommendations": recommend(features, top_factors, risk_class),
        "delay_estimate": predict_delay_days(artifact, row),
    }


def predict(project) -> dict:
    """Risk class, probability and SHAP factors for one project."""
    from app.risk import missing_inputs

    features = extract_features(project)
    return score_features_with_shap(features, project.current_stage, missing_inputs(project))
