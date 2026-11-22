"""
Central database module for the Universal Data Pipeline Orchestration Platform.

This module provides:
  - SQLAlchemy engine configured for Supabase PostgreSQL with SSL
  - SessionLocal factory for database sessions
  - get_db() FastAPI dependency
  - check_db_connection() health-check helper

Both FastAPI and the ETL Worker import from here to ensure a single,
consistent database connection configuration.
"""
from dotenv import load_dotenv

# Load .env before anything else; pydantic-settings also does this,
# but being explicit guarantees dotenv values are available even when
# this module is imported standalone (e.g. by the ETL worker).
load_dotenv(dotenv_path=".env", override=False)
load_dotenv(dotenv_path="../.env", override=False)

# Re-export everything from session.py so callers can use either module
from app.db.session import (  # noqa: E402, F401
    engine,
    SessionLocal,
    get_db,
    check_db_connection,
    get_normalized_database_url,
)

__all__ = [
    "engine",
    "SessionLocal",
    "get_db",
    "check_db_connection",
    "get_normalized_database_url",
]
