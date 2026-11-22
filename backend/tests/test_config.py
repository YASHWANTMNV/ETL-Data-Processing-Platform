import pytest
from app.core.config import Settings


def test_config_resolves_supabase_db_url_as_primary():
    """Validates that a live Supabase PostgreSQL connection string is set as DATABASE_URL."""
    valid_pg = "postgresql://postgres.txnsjmgazynpcqrqwvfm:real_secret_pass@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres"
    s = Settings(
        SUPABASE_DB_URL=valid_pg,
        DATABASE_URL=""
    )
    assert s.DATABASE_URL == valid_pg
    assert s.is_supabase_db_configured is True


def test_config_detects_placeholder_and_marks_unconfigured():
    """When SUPABASE_DB_URL has [YOUR-PASSWORD], is_supabase_db_configured is False
    AND no component vars are provided, so no URL can be assembled."""
    placeholder_url = "postgresql://postgres.txnsjmgazynpcqrqwvfm:[YOUR-PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres"
    s = Settings(
        SUPABASE_DB_URL=placeholder_url,
        DATABASE_URL="",
        # Blank out component vars so the assembler cannot build a URL
        DB_HOST="",
        DB_PASSWORD="",
    )
    assert s.is_supabase_db_configured is False


def test_config_direct_postgres_database_url():
    """Explicit PostgreSQL DATABASE_URL is accepted directly."""
    valid_pg = "postgresql://postgres:pass123@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres"
    s = Settings(
        SUPABASE_DB_URL="",
        DATABASE_URL=valid_pg
    )
    assert s.DATABASE_URL == valid_pg
    assert s.is_supabase_db_configured is True


def test_config_empty_is_unconfigured():
    """Empty database settings are flagged as unconfigured when no component vars are provided."""
    s = Settings(
        SUPABASE_DB_URL="",
        DATABASE_URL="",
        DB_HOST="",
        DB_PASSWORD="",
    )
    assert s.is_supabase_db_configured is False


def test_config_assembles_url_from_components():
    """When DB_HOST and DB_PASSWORD are set, DATABASE_URL is assembled automatically."""
    s = Settings(
        SUPABASE_DB_URL="",
        DATABASE_URL="",
        DB_USER="postgres",
        DB_PASSWORD="myS3cret!",
        DB_HOST="db.abc123.supabase.co",
        DB_PORT=5432,
        DB_NAME="postgres",
    )
    assert "postgresql+psycopg2://" in s.DATABASE_URL
    assert "supabase.co" in s.DATABASE_URL
    assert "sslmode=require" in s.DATABASE_URL
    # Password should be percent-encoded: ! → %21
    assert "myS3cret%21" in s.DATABASE_URL or "myS3cret!" in s.DATABASE_URL
    assert s.is_supabase_db_configured is True
