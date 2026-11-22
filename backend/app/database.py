import logging
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase, Session
from app.config import settings

logger = logging.getLogger("etl_platform.database")


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy ORM models."""
    pass


def get_engine(db_url: str = None):
    url = db_url or settings.get_database_url()
    connect_args = {}
    engine_kwargs = {
        "pool_pre_ping": True,
        "echo": False,
    }
    if "mysql" in url:
        connect_args = {"charset": "utf8mb4", "connect_timeout": 5}
        engine_kwargs["pool_recycle"] = 3600
        engine_kwargs["pool_size"] = 10
        engine_kwargs["max_overflow"] = 5
    elif "sqlite" in url:
        connect_args = {"check_same_thread": False}

    return create_engine(url, connect_args=connect_args, **engine_kwargs)


db_url = settings.get_database_url()
try:
    engine = get_engine(db_url)
except Exception as e:
    logger.warning("Failed to initialize database engine for %s: %s", db_url, e)
    # Fallback to local SQLite if MySQL is not immediately reachable on boot
    engine = get_engine("sqlite:///./etl_platform.db")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for per-request database sessions."""
    db = SessionLocal()
    try:
        yield db
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        logger.error("Database session transaction error: %s", exc)
        raise
    finally:
        try:
            db.close()
        except Exception:
            pass


def check_db_connection() -> bool:
    """Verifies database reachability via SELECT 1."""
    try:
        with engine.connect() as conn:
            result = conn.execute(text("SELECT 1"))
            return result.scalar() == 1
    except Exception as exc:
        logger.warning("Database connectivity check failed: %s", exc)
        return False


def seed_initial_pipelines(db: Session) -> None:
    """Seeds foundational pipelines into pipeline_registry if not already present."""
    from app.models.pipeline import PipelineRegistry

    initial_pipelines = [
        {
            "id": "pipe-missing-val",
            "pipeline_name": "Missing Value Handler",
            "description": "Detects missing values column-wise and applies mean, median, mode imputation or constant replacement.",
            "module_name": "missing_values",
            "enabled": True,
            "execution_order": 1,
            "configuration": {
                "numeric_imputation": "median",
                "categorical_imputation": "mode",
                "drop_threshold_pct": None,
            },
        },
        {
            "id": "pipe-duplicates",
            "pipeline_name": "Duplicate Detector",
            "description": "Identifies exact and key-based duplicate records, reporting counts and quarantining duplicates.",
            "module_name": "duplicates",
            "enabled": True,
            "execution_order": 2,
            "configuration": {
                "key_columns": [],
                "action": "quarantine",
            },
        },
        {
            "id": "pipe-data-types",
            "pipeline_name": "Data Type Validator",
            "description": "Infers and converts columns to correct primitive types (integers, floats, dates) tracking failed coercions.",
            "module_name": "data_types",
            "enabled": True,
            "execution_order": 3,
            "configuration": {
                "date_formats": ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"],
                "strict_numeric": False,
            },
        },
        {
            "id": "pipe-outliers",
            "pipeline_name": "Outlier Detector",
            "description": "Flags numeric anomalies using IQR method without silent data deletion.",
            "module_name": "outliers",
            "enabled": True,
            "execution_order": 4,
            "configuration": {
                "iqr_multiplier": 1.5,
                "flag_only": True,
            },
        },
        {
            "id": "pipe-standardize",
            "pipeline_name": "Data Standardization",
            "description": "Trims whitespace, unifies string casing, and standardizes categorical representations.",
            "module_name": "standardization",
            "enabled": True,
            "execution_order": 5,
            "configuration": {
                "trim_strings": True,
                "case_transformation": None,
                "category_mappings": {},
            },
        },
        {
            "id": "pipe-validation",
            "pipeline_name": "Data Validation",
            "description": "Enforces null constraints, range limits, and regex format validations (e.g. email).",
            "module_name": "validation",
            "enabled": True,
            "execution_order": 6,
            "configuration": {
                "required_columns": [],
                "range_constraints": {},
                "email_columns": [],
            },
        },
    ]

    for p_data in initial_pipelines:
        existing = db.query(PipelineRegistry).filter_by(module_name=p_data["module_name"]).first()
        if not existing:
            pipeline = PipelineRegistry(
                id=p_data["id"],
                pipeline_name=p_data["pipeline_name"],
                description=p_data["description"],
                module_name=p_data["module_name"],
                enabled=p_data["enabled"],
                execution_order=p_data["execution_order"],
                configuration=p_data["configuration"],
            )
            db.add(pipeline)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        logger.warning("Initial pipeline seeding note: %s", e)


def init_db() -> None:
    """Creates all database tables and seeds initial pipelines."""
    import app.models  # Ensure all models are registered with Base.metadata
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_pipelines(db)
    finally:
        db.close()
