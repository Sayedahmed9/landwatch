# LANDWATCH

Predictive analytics for early detection of land acquisition delays across highway corridors (`3A → 3C → 3D → 3G → 3H → 3E`).

**Made by Sayed Ahmed**

> **Note:** All project records and training data in this prototype are **synthetic** and labelled as such. Scores support human officers — they are not automated decisions or validated real-world forecasts.

## What's Inside

- **Backend (`app/`):** FastAPI + SQLAlchemy + SHAP explainability.
  - Uses PostgreSQL when `DATABASE_URL` in `.env` is reachable.
  - Automatically falls back to an auto-seeded local SQLite demo database (`landwatch.db`) if PostgreSQL is offline.
  - Serves the trained model (`ml/artifacts/model.joblib`, `logistic_regression-v1`) with real SHAP explanations and deterministic recommendation rules (`app/factor_config.py`).
- **Frontend (`frontend/`):** Next.js 14 (App Router, TypeScript, Tailwind CSS, Leaflet).
  - `/` — Landing page
  - `/dashboard` — Ranked risk caseload, KPI summary, search & filters, live model/DB provenance
  - `/projects/[id]` — Stage tracker, SHAP factors, recommendations, what-if simulator, progress recording, and review flags
  - `/projects/new` — **Assess a site** studio with interactive map, quick-select corridors, risk estimate gauge, and one-click project tracking
- **ML Pipeline (`ml/`):** Synthetic dataset generator (`ml/generate_dataset.py`) and time-split trainer (`ml/train.py`).

## Quick Start

### 1. Backend (FastAPI)

```powershell
# Retrain model artifact if scikit-learn version differs
.\.venv\Scripts\python.exe -m ml.train

# Start API server (http://127.0.0.1:8000, docs at /docs)
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev   # http://localhost:3000
```

## Author

Made by **Sayed Ahmed** ([@Sayedahmed9](https://github.com/Sayedahmed9))
