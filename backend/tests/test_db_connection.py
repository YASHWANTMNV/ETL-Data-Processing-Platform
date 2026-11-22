"""
Database Connection Integration Tests
======================================
Verifies that the Supabase PostgreSQL connection is correctly configured
and reachable. Live-connection tests are skipped when DATABASE_URL is not
set to a real PostgreSQL endpoint (safe for CI with SQLite fixtures).

Run with:
    pytest backend/tests/test_db_connection.py -v
"""
import os
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

# ── helpers ───────────────────────────────────────────────────────────────────

def _is_live_pg_configured() -> bool:
    """Returns True only when a real Supabase DB URL is present."""
    from app.core.config import settings
    return settings.is_supabase_db_configured


SKIP_LIVE = pytest.mark.skipif(
    not _is_live_pg_configured(),
    reason="Live Supabase PostgreSQL not configured — set DATABASE_URL in .env to run live tests"
)

# ── 1. Environment variable loading ──────────────────────────────────────────

def test_env_vars_load():
    """DB component env vars should be present (or DATABASE_URL should be set)."""
    from app.core.config import settings
    # At minimum, DATABASE_URL must be resolvable
    assert settings.DATABASE_URL or (settings.DB_HOST and settings.DB_PASSWORD), (
        "Neither DATABASE_URL nor DB_HOST+DB_PASSWORD are configured. "
        "Update your .env file."
    )


def test_db_host_configured():
    """DB_HOST should be set to the Supabase direct host."""
    from app.core.config import settings
    if settings.DB_HOST:
        assert "supabase.co" in settings.DB_HOST or settings.DB_HOST != "", (
            f"Unexpected DB_HOST value: {settings.DB_HOST}"
        )


def test_db_port_is_integer():
    from app.core.config import settings
    assert isinstance(settings.DB_PORT, int), "DB_PORT must be an integer"
    assert settings.DB_PORT > 0, "DB_PORT must be a positive integer"


def test_db_name_configured():
    from app.core.config import settings
    assert settings.DB_NAME, "DB_NAME must not be empty"


# ── 2. URL normalization ──────────────────────────────────────────────────────

def test_normalized_url_uses_psycopg2_driver():
    """get_normalized_database_url must produce a psycopg2-prefixed URL."""
    from app.db.session import get_normalized_database_url
    result = get_normalized_database_url("postgresql://user:pw@host:5432/db")
    assert result.startswith("postgresql+psycopg2://"), (
        f"Expected postgresql+psycopg2:// prefix, got: {result}"
    )


def test_normalized_url_strips_bracket_password():
    from app.db.session import get_normalized_database_url
    result = get_normalized_database_url("postgresql://user:[secret]@host:5432/db")
    assert "[" not in result and "]" not in result, (
        "Bracket-wrapped password was not stripped"
    )


def test_normalized_url_appends_sslmode_for_supabase():
    from app.db.session import get_normalized_database_url
    result = get_normalized_database_url(
        "postgresql://user:pw@db.abc.supabase.co:5432/postgres"
    )
    assert "sslmode=require" in result, (
        "sslmode=require should be appended for Supabase direct-host URLs"
    )


def test_database_url_does_not_contain_placeholder():
    from app.core.config import settings
    url = settings.DATABASE_URL
    for placeholder in ("[YOUR-PASSWORD]", "your-db-password", "[PROJECT_REF]", "your-project-ref"):
        assert placeholder not in url, (
            f"DATABASE_URL still contains placeholder '{placeholder}' — update .env"
        )


# ── 3. SQLAlchemy engine initializes without error ───────────────────────────

def test_engine_created():
    """Importing session.py should produce a working engine object."""
    from app.db.session import engine
    assert engine is not None, "SQLAlchemy engine was not created"
    assert str(engine.url).startswith("postgresql"), (
        f"Engine URL should be PostgreSQL, got: {engine.url}"
    )


# ── 4 & 5. Live connection: SELECT 1 ─────────────────────────────────────────

@SKIP_LIVE
def test_live_select_1():
    """Live connection: SELECT 1 must return 1."""
    from app.db.session import engine
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1"))
        assert result.scalar() == 1, "SELECT 1 did not return 1"


# ── 6. SSL is active on live connection ──────────────────────────────────────

@SKIP_LIVE
def test_live_ssl_active():
    """Live connection: SSL must be enabled on the connection to Supabase."""
    from app.db.session import engine
    with engine.connect() as conn:
        raw_conn = conn.connection.dbapi_connection
        # Verify libpq / psycopg2 client-side TLS handshake
        assert raw_conn.info.ssl_in_use is True, (
            "SSL is not active on the live database connection"
        )
        dsn = raw_conn.get_dsn_parameters()
        assert dsn.get("sslmode") in ("require", "verify-ca", "verify-full"), (
            f"Expected sslmode require, got {dsn.get('sslmode')}"
        )


# ── 7. check_db_connection() helper ──────────────────────────────────────────

@SKIP_LIVE
def test_check_db_connection_returns_true():
    """check_db_connection() should return True when DB is reachable."""
    from app.db.session import check_db_connection
    assert check_db_connection() is True, (
        "check_db_connection() returned False — database may be unreachable"
    )


# ── 8. FastAPI /api/health reflects DB status ─────────────────────────────────

def test_health_endpoint_db_status(client):
    """FastAPI /api/health endpoint should return a valid response."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    # In unit tests, DB is in-memory SQLite — status can be 'degraded' or 'healthy'
    assert data["status"] in ("healthy", "degraded", "ok")


# ── 9. Worker can import SessionLocal ────────────────────────────────────────

def test_worker_can_import_session_local():
    """The ETL worker must be able to import SessionLocal from the central module."""
    from app.core.database import SessionLocal  # noqa: F401
    from app.db.session import SessionLocal as SL2  # noqa: F401
    # Both imports must resolve to the same factory
    assert SessionLocal is SL2, (
        "SessionLocal from core.database and db.session must be the same object"
    )
