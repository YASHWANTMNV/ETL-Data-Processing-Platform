import os
import sys
from pathlib import Path
import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

# Add backend to sys.path
backend_path = Path(__file__).resolve().parent.parent
if str(backend_path) not in sys.path:
    sys.path.insert(0, str(backend_path))

from app.database import Base, get_db, seed_initial_pipelines
import app.models  # Register all models with Base
from app.main import app
from app.config import settings

# Test in-memory SQLite database
TEST_DATABASE_URL = "sqlite:///:memory:"

test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="session", autouse=True)
def configure_test_storage(tmp_path_factory):
    """Overrides storage directories to a temporary folder during testing."""
    temp_dir = tmp_path_factory.mktemp("etl_test_data")
    settings.DATA_RAW_DIR = str(temp_dir / "raw")
    settings.DATA_PROCESSED_DIR = str(temp_dir / "processed")
    settings.DATA_REPORTS_DIR = str(temp_dir / "reports")
    settings.DATA_QUARANTINE_DIR = str(temp_dir / "quarantine")


@pytest.fixture(autouse=True)
def setup_test_db():
    """Initializes tables and seeds pipelines for each test."""
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    seed_initial_pipelines(session)
    session.close()
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture
def db_session():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
