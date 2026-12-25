from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import model as trained_model
from app.core.config import settings
from app.database import get_db_mode
from app.routers import admin, crud, estimate, projects

app = FastAPI(
    title=settings.app_name,
    description="Predictive analytics API for early detection of land acquisition delays.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router)
app.include_router(crud.router)
app.include_router(estimate.router)
app.include_router(admin.router)


@app.get("/health", tags=["meta"])
def health():
    artifact = trained_model.load_artifact()
    return {
        "status": "ok",
        "app": settings.app_name,
        "database": get_db_mode(),
        "model_loaded": artifact is not None,
        "model_version": artifact["model_version"] if artifact else "rule-based-placeholder-v0",
    }
