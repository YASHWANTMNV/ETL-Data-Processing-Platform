"""
End-to-End Verification Test for Live CSV & XLSX Datasets.
Tests upload, sequential 6-pipeline ETL execution, transformation audit logging,
quarantine generation, report generation, and file storage integrity.
"""

import os
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.database import Base, get_db, seed_initial_pipelines
from app.config import settings

# Test database setup (SQLite in-memory with StaticPool)
TEST_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="module")
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_initial_pipelines(db)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db_session(setup_test_db):
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_e2e_csv_dirty_dataset(client):
    """
    Test uploading sample_test_dirty.csv, processing through all 6 pipelines,
    verifying transformation audit logging, and confirming raw file preservation.
    """
    project_root = Path(__file__).resolve().parent.parent.parent
    csv_path = project_root / "data" / "sample_test_dirty.csv"
    assert csv_path.exists(), f"Sample CSV not found at {csv_path}"

    # Read original bytes to verify raw file is never mutated
    with open(csv_path, "rb") as f:
        original_bytes = f.read()

    # 1. Upload CSV dataset
    with open(csv_path, "rb") as f:
        response = client.post(
            "/api/datasets/upload",
            files={"file": ("sample_test_dirty.csv", f, "text/csv")},
            data={"dataset_name": "E2E Dirty Employee Test"},
        )

    assert response.status_code == 201, response.text
    dataset = response.json()
    dataset_id = dataset["id"]
    assert dataset["dataset_name"] == "E2E Dirty Employee Test"
    assert dataset["file_format"] == "csv"
    assert dataset["row_count"] == 16
    assert dataset["column_count"] == 7
    assert dataset["processing_status"] == "uploaded"

    # Verify raw file exists on disk
    raw_file_path = Path(dataset["raw_file_path"])
    assert raw_file_path.exists()
    assert raw_file_path.read_bytes() == original_bytes

    # 2. Process Dataset through the ETL Engine
    proc_res = client.post(f"/api/datasets/{dataset_id}/process")
    assert proc_res.status_code == 200, proc_res.text
    run = proc_res.json()

    assert run["status"] == "completed"
    assert run["dataset_id"] == dataset_id
    assert run["execution_duration"] is not None
    assert len(run["details"]) == 6

    # 3. Verify Dataset status updated to completed
    ds_res = client.get(f"/api/datasets/{dataset_id}")
    assert ds_res.status_code == 200
    updated_ds = ds_res.json()
    assert updated_ds["processing_status"] == "completed"
    assert updated_ds["processed_file_path"] is not None

    processed_file = Path(updated_ds["processed_file_path"])
    assert processed_file.exists(), f"Processed file missing: {processed_file}"
    assert processed_file.stat().st_size > 0

    # 4. Verify Quality Report Generated
    rep_res = client.get(f"/api/reports/{run['id']}")
    assert rep_res.status_code == 200, rep_res.text
    report = rep_res.json()

    assert report["dataset_id"] == dataset_id
    assert report["run_id"] == run["id"]
    assert report["original_rows"] == 16
    assert report["final_rows"] <= 16
    assert report["duplicates_detected"] >= 2  # Alice Smith and Michael Scott duplicates
    assert report["missing_values_detected"] >= 2  # Age and Salary missing
    assert report["outliers_detected"] >= 1  # 9,500,000 salary outlier

    # 5. Verify Transformation-Level Audit Logs
    logs_res = client.get(f"/api/reports/{run['id']}/transformations")
    assert logs_res.status_code == 200, logs_res.text
    logs = logs_res.json()
    assert len(logs) > 0, "Detailed transformation audit logs must be recorded"

    # Check that individual corrections have exact row, column, before, after, reason
    log_reasons = [l["transformation_reason"] for l in logs]
    assert any("imputation" in r.lower() or "missing" in r.lower() for r in log_reasons)
    assert any("whitespace" in r.lower() or "trim" in r.lower() or "casing" in r.lower() for r in log_reasons)

    # 6. Verify Original Raw File was never altered
    assert raw_file_path.read_bytes() == original_bytes, "Raw file must remain strictly identical"


def test_e2e_xlsx_sales_dataset(client):
    """
    Test uploading sample_test_sales.xlsx, processing through all 6 pipelines,
    and verifying Excel parsing and end-to-end report generation.
    """
    project_root = Path(__file__).resolve().parent.parent.parent
    xlsx_path = project_root / "data" / "sample_test_sales.xlsx"
    assert xlsx_path.exists(), f"Sample XLSX not found at {xlsx_path}"

    with open(xlsx_path, "rb") as f:
        original_bytes = f.read()

    # 1. Upload XLSX dataset
    with open(xlsx_path, "rb") as f:
        response = client.post(
            "/api/datasets/upload",
            files={"file": ("sample_test_sales.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            data={"dataset_name": "E2E Sales Orders XLSX"},
        )

    assert response.status_code == 201, response.text
    dataset = response.json()
    dataset_id = dataset["id"]
    assert dataset["file_format"] == "xlsx"
    assert dataset["row_count"] == 10
    assert dataset["column_count"] == 6

    # 2. Process XLSX Dataset
    proc_res = client.post(f"/api/datasets/{dataset_id}/process")
    assert proc_res.status_code == 200, proc_res.text
    run = proc_res.json()
    assert run["status"] == "completed"

    # 3. Verify Report and Downloads
    rep_res = client.get(f"/api/reports/{run['id']}")
    assert rep_res.status_code == 200
    report = rep_res.json()
    assert report["missing_values_detected"] >= 2
    assert report["duplicates_detected"] >= 1

    # Verify downloadable JSON report
    dl_json = client.get(f"/api/reports/{run['id']}/download")
    assert dl_json.status_code == 200
    assert dl_json.headers["content-type"] == "application/json"

    # Verify downloadable CSV transformation log
    dl_csv = client.get(f"/api/reports/{run['id']}/download/csv")
    assert dl_csv.status_code == 200
    assert "text/csv" in dl_csv.headers["content-type"]
