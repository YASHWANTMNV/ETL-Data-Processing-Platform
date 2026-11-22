"""
Database session management for the Universal Data Pipeline Orchestration Platform.

Uses SQLAlchemy with psycopg2-binary for Supabase PostgreSQL connectivity.
SSL is enforced for all production PostgreSQL connections.
"""
from typing import Generator

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session

# Explicitly load .env (also loaded by pydantic-settings; belt-and-suspenders here)
load_dotenv(dotenv_path=".env", override=False)
load_dotenv(dotenv_path="../.env", override=False)

from app.core.config import settings  # noqa: E402  (import after dotenv)
from app.core.logging import logger   # noqa: E402


def get_normalized_database_url(url: str) -> str:
    """
    Normalizes a PostgreSQL URL to use psycopg2 driver for SQLAlchemy 2.0+.

    - Converts ``postgresql://`` or ``postgres://`` → ``postgresql+psycopg2://``
    - Strips accidental placeholder brackets around passwords  (e.g. ``:[secret]@``)
    - Appends ``sslmode=require`` for Supabase direct-host connections if missing
    """
    if not url:
        return "postgresql+psycopg2://postgres:password@localhost:5432/postgres"

    # Strip accidental placeholder brackets around password if present (e.g. :[secret]@)
    if "@" in url and "://" in url:
        scheme_user_pw, host_db = url.split("@", 1)
        if ":" in scheme_user_pw:
            scheme_user, pw = scheme_user_pw.rsplit(":", 1)
            if pw.startswith("[") and pw.endswith("]"):
                pw = pw[1:-1]
                url = f"{scheme_user}:{pw}@{host_db}"

    # Normalize driver prefix
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)

    # Append sslmode=require for Supabase connections if not already set
    if "supabase" in url and "sslmode" not in url:
        separator = "&" if "?" in url else "?"
        url = f"{url}{separator}sslmode=require"

    return url


def _build_engine_kwargs(url: str) -> dict:
    """Returns SQLAlchemy engine kwargs appropriate for the given URL."""
    kwargs: dict = {
        "pool_pre_ping": True,
        "echo": False,
    }
    if "postgresql" in url or "postgres" in url:
        kwargs["pool_size"] = settings.DATABASE_POOL_SIZE
        kwargs["max_overflow"] = settings.DATABASE_MAX_OVERFLOW
        kwargs["pool_recycle"] = 1800
        # psycopg2 connect_timeout ensures connection attempts fail fast
        # (avoids indefinite hangs in sandboxed/offline environments)
        kwargs["connect_args"] = {"connect_timeout": 10}
    return kwargs


# ── Build the application engine ──────────────────────────────────────────────
db_url = get_normalized_database_url(settings.DATABASE_URL)
_engine_kwargs = _build_engine_kwargs(db_url)

try:
    engine = create_engine(db_url, **_engine_kwargs)
    logger.info("SQLAlchemy engine created for %s", settings.DB_HOST or "configured database")
except Exception as exc:  # pragma: no cover
    logger.error("Failed to create SQLAlchemy engine: %s", exc)
    raise

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """
    FastAPI dependency that provides a database session per request.
    Rolls back automatically in case of unhandled exceptions.
    """
    db = SessionLocal()
    try:
        yield db
    except Exception as e:
        try:
            db.rollback()
        except Exception:
            pass
        logger.error("Database session error: %s", e)
        raise
    finally:
        try:
            db.close()
        except Exception:
            pass


def check_db_connection() -> bool:
    """
    Verifies the database is reachable by executing a lightweight query.
    Returns True on success, False on failure.
    """
    try:
        with engine.connect() as conn:
            result = conn.execute(text("SELECT 1"))
            return result.scalar() == 1
    except Exception as exc:
        logger.warning("Database connectivity check failed: %s", exc)
        return False
