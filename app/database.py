import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.core.config import settings

logger = logging.getLogger(__name__)

Base = declarative_base()

_REPO_ROOT = Path(__file__).resolve().parent.parent
_SQLITE_PATH = Path(os.getenv("SQLITE_FALLBACK_PATH", str(_REPO_ROOT / "landwatch.db")))
_SQLITE_URL = f"sqlite:///{_SQLITE_PATH.as_posix()}"

_engine = None
_SessionLocal = None
_db_mode = "uninitialized"  # "postgresql" | "sqlite-local" | "unavailable"


def _attach_sqlite_pragmas(engine) -> None:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _seed_sqlite_if_empty(session_factory) -> None:
    """Populate the local SQLite fallback DB with the same synthetic demo data as seed.py."""
    from app.models import (
        AcquisitionStageHistory,
        CompensationRecord,
        DataSource,
        Litigation,
        Project,
    )

    db: Session = session_factory()
    try:
        if db.query(Project).count() > 0:
            return

        now = datetime.now(timezone.utc)
        days_ago = lambda n: now - timedelta(days=n)  # noqa: E731
        stage_sequence = ["3A", "3C", "3D", "3G", "3H", "3E"]

        demo_projects = [
            (
                dict(
                    project_id=1,
                    name="NH-44 Nagpur Bypass — Package III",
                    location="Nagpur, Maharashtra",
                    sector="National Highway",
                    area=142.5,
                    paf_count=312,
                    current_stage="3D",
                    latitude=21.1458,
                    longitude=79.0882,
                    rehabilitation_progress_pct=48.0,
                    created_at=datetime(2024, 2, 15, 8, 30, tzinfo=timezone.utc),
                ),
                200,
                [
                    ("pending", "Title dispute", 150),
                    ("pending", "Compensation dispute", 90),
                    ("resolved", "Title dispute", 400),
                ],
                62.0,
            ),
            (
                dict(
                    project_id=2,
                    name="NH-19 Varanasi Ring Road — Phase 2",
                    location="Varanasi, Uttar Pradesh",
                    sector="National Highway",
                    area=89.3,
                    paf_count=187,
                    current_stage="3A",
                    latitude=25.3176,
                    longitude=82.9739,
                    rehabilitation_progress_pct=91.0,
                    created_at=datetime(2024, 6, 10, 10, 0, tzinfo=timezone.utc),
                ),
                25,
                [],
                88.0,
            ),
            (
                dict(
                    project_id=3,
                    name="NH-48 Rajmarg Extension — Surat Corridor",
                    location="Surat, Gujarat",
                    sector="National Highway",
                    area=210.0,
                    paf_count=445,
                    current_stage="3G",
                    latitude=21.1702,
                    longitude=72.8311,
                    rehabilitation_progress_pct=34.0,
                    created_at=datetime(2023, 11, 3, 9, 15, tzinfo=timezone.utc),
                ),
                310,
                [
                    ("pending", "Compensation dispute", 280),
                    ("pending", "Title dispute", 240),
                    ("pending", "Valuation challenge", 120),
                    ("pending", "Rehabilitation claim", 60),
                ],
                41.0,
            ),
            (
                dict(
                    project_id=4,
                    name="NH-16 Vijayawada Eastern Bypass",
                    location="Vijayawada, Andhra Pradesh",
                    sector="National Highway",
                    area=67.8,
                    paf_count=98,
                    current_stage="3C",
                    latitude=16.5062,
                    longitude=80.6480,
                    rehabilitation_progress_pct=72.0,
                    created_at=datetime(2024, 8, 22, 7, 45, tzinfo=timezone.utc),
                ),
                70,
                [("pending", "Valuation challenge", 40)],
                74.0,
            ),
            (
                dict(
                    project_id=5,
                    name="NH-27 Gorakhpur–Ayodhya Link — Section B",
                    location="Ayodhya, Uttar Pradesh",
                    sector="National Highway",
                    area=155.2,
                    paf_count=276,
                    current_stage="3H",
                    latitude=26.7922,
                    longitude=82.1998,
                    rehabilitation_progress_pct=61.0,
                    created_at=datetime(2023, 12, 18, 11, 20, tzinfo=timezone.utc),
                ),
                95,
                [("pending", "Rehabilitation claim", 70), ("resolved", "Title dispute", 300)],
                68.0,
            ),
        ]

        for fields, stage_days, litigations, compensation in demo_projects:
            project = Project(**fields)
            db.add(project)
            db.flush()

            entered = fields["created_at"]
            for stage in stage_sequence[: stage_sequence.index(fields["current_stage"])]:
                exited = entered + timedelta(days=45)
                db.add(
                    AcquisitionStageHistory(
                        project_id=project.project_id,
                        stage=stage,
                        entered_at=entered,
                        exited_at=exited,
                        days_in_stage=45,
                    )
                )
                entered = exited

            db.add(
                AcquisitionStageHistory(
                    project_id=project.project_id,
                    stage=fields["current_stage"],
                    entered_at=days_ago(stage_days),
                    exited_at=None,
                    days_in_stage=None,
                )
            )

            for status, lit_type, filed in litigations:
                db.add(
                    Litigation(
                        project_id=project.project_id,
                        status=status,
                        type=lit_type,
                        filed_at=days_ago(filed),
                        resolved_at=None if status == "pending" else days_ago(filed - 30),
                    )
                )

            db.add(
                CompensationRecord(
                    project_id=project.project_id,
                    compensation_pct=compensation,
                    updated_at=days_ago(15),
                )
            )

        if db.query(DataSource).count() == 0:
            demo_sources = [
                (
                    "Bhoomi Rashi (MoRTH)",
                    "bhoomi_rashi",
                    "Primary candidate. Access not yet obtained; label availability unconfirmed.",
                ),
                (
                    "MoRTH annual reports",
                    "morth",
                    "Aggregate only — useful for sanity-checking magnitudes, not training.",
                ),
                (
                    "NHAI project status pages",
                    "nhai",
                    "Possible weak target-vs-actual proxy label for a small real sample.",
                ),
                (
                    "Synthetic generator (local fallback)",
                    "synthetic",
                    "In use for the prototype demo. Never presented as real-world validation.",
                ),
            ]
            for name, type_, notes in demo_sources:
                db.add(DataSource(name=name, type=type_, coverage_notes=notes))

        db.commit()
        logger.info("Seeded local SQLite demo database with %d synthetic projects.", len(demo_projects))
    except Exception as exc:
        db.rollback()
        logger.warning("Failed to seed local SQLite database: %s", exc)
    finally:
        db.close()


def _init_sqlite_engine():
    # Ensure all models are imported before create_all.
    import app.models  # noqa: F401

    engine = create_engine(
        _SQLITE_URL,
        future=True,
        connect_args={"check_same_thread": False},
    )
    _attach_sqlite_pragmas(engine)
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    _seed_sqlite_if_empty(factory)
    return engine, factory


def _get_engine():
    """Try configured DATABASE_URL first; fall back to local SQLite if unreachable."""
    global _engine, _SessionLocal, _db_mode
    if _engine is not None:
        return _engine

    url = settings.database_url
    if url.startswith("sqlite"):
        try:
            _engine, _SessionLocal = _init_sqlite_engine()
            _db_mode = "sqlite-local"
            return _engine
        except Exception as exc:
            logger.warning("SQLite init failed: %s", exc)
            _db_mode = "unavailable"
            return None

    # Attempt primary database (e.g., PostgreSQL / Supabase).
    try:
        candidate = create_engine(
            url,
            pool_pre_ping=True,
            future=True,
            connect_args={"connect_timeout": 2} if "postgresql" in url else {},
        )
        with candidate.connect() as conn:
            conn.execute(text("SELECT 1"))
        _engine = candidate
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
        _db_mode = "postgresql"
        logger.info("Connected to primary PostgreSQL database.")
        return _engine
    except Exception as exc:
        logger.warning(
            "Primary DB unreachable (%s) — falling back to local SQLite database at %s.",
            exc.__class__.__name__,
            _SQLITE_PATH,
        )

    # Automatic local SQLite fallback so every feature works without external DB setup.
    try:
        _engine, _SessionLocal = _init_sqlite_engine()
        _db_mode = "sqlite-local"
        return _engine
    except Exception as exc:
        logger.warning("Local SQLite fallback failed: %s", exc)
        _db_mode = "unavailable"
        return None


def get_db_mode() -> str:
    _get_engine()
    return _db_mode


def SessionLocal() -> Session:
    """Create a standalone session (used by scripts like seed.py)."""
    _get_engine()
    if _SessionLocal is None:
        raise RuntimeError("No database engine is available.")
    return _SessionLocal()


class _NullSession:
    """Drop-in replacement when neither Postgres nor SQLite can be initialized."""

    def query(self, *_a, **_kw):
        return self

    def options(self, *_a):
        return self

    def filter(self, *_a):
        return self

    def filter_by(self, **_kw):
        return self

    def order_by(self, *_a):
        return self

    def all(self):
        return []

    def first(self):
        return None

    def count(self):
        return 0

    def add(self, *_a):
        pass

    def delete(self, *_a):
        pass

    def flush(self):
        pass

    def commit(self):
        pass

    def rollback(self):
        pass

    def refresh(self, *_a):
        pass

    def close(self):
        pass

    def execute(self, *_a, **_kw):
        return None

    def __enter__(self):
        return self

    def __exit__(self, *_a):
        pass


def get_db():
    """FastAPI dependency — yields a real Session (Postgres or local SQLite fallback)."""
    engine = _get_engine()
    if engine is None or _SessionLocal is None:
        yield _NullSession()
        return

    db: Session = _SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        yield db
    except OperationalError as exc:
        logger.warning("DB connection failed: %s — yielding NullSession for this request.", exc)
        db.close()
        yield _NullSession()
    finally:
        try:
            db.close()
        except Exception:
            pass
