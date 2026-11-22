import io
import pytest


def test_list_datasets_empty(client):
    """Initially the dataset registry returns an empty list."""
    response = client.get("/api/datasets")
    assert response.status_code == 200
    data = response.json()
    assert data["items"] == []
    assert data["total"] == 0


def test_upload_valid_csv(client):
    """Uploads a valid CSV dataset and verifies metadata and schema inference."""
    csv_content = b"customer_id,transaction_amount,currency,timestamp\n101,45.50,USD,2026-01-01\n102,120.00,EUR,2026-01-02\n"
    files = {"file": ("sample_transactions.csv", io.BytesIO(csv_content), "text/csv")}
    data = {"name": "Test Transactions", "description": "Sample test dataset"}

    response = client.post("/api/datasets/upload", data=data, files=files)
    assert response.status_code == 201
    result = response.json()
    assert result["name"] == "Test Transactions"
    assert result["original_filename"] == "sample_transactions.csv"
    assert result["status"] == "uploaded"
    assert result["column_count"] == 4
    assert result["target_table_name"].startswith("wh_ds_")
    
    dataset_id = result["id"]

    # Verify get by ID
    get_res = client.get(f"/api/datasets/{dataset_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == dataset_id

    # Verify schema inference
    schema_res = client.get(f"/api/datasets/{dataset_id}/schema")
    assert schema_res.status_code == 200
    schema_data = schema_res.json()
    assert schema_data["detected_delimiter"] == ","
    assert len(schema_data["schema_definition"]["columns"]) == 4


def test_upload_non_csv_rejected(client):
    """Ensures non-CSV files are rejected with 400 Bad Request."""
    txt_content = b"This is not a CSV file."
    files = {"file": ("notes.txt", io.BytesIO(txt_content), "text/plain")}
    data = {"name": "Invalid File"}

    response = client.post("/api/datasets/upload", data=data, files=files)
    assert response.status_code == 400
    assert "Only CSV files" in response.json()["detail"]


def test_upload_empty_csv_rejected(client):
    """Ensures empty CSV files are rejected."""
    files = {"file": ("empty.csv", io.BytesIO(b""), "text/csv")}
    data = {"name": "Empty File"}

    response = client.post("/api/datasets/upload", data=data, files=files)
    assert response.status_code == 400
    assert "empty" in response.json()["detail"].lower()


def test_dataset_quality_not_generated_yet(client):
    """Checks that accessing quality metrics for unprofiled dataset returns 404."""
    csv_content = b"col1,col2\nval1,val2\n"
    files = {"file": ("data.csv", io.BytesIO(csv_content), "text/csv")}
    res = client.post("/api/datasets/upload", data={"name": "Data"}, files=files)
    dataset_id = res.json()["id"]

    quality_res = client.get(f"/api/datasets/{dataset_id}/quality")
    assert quality_res.status_code == 404
    assert "not generated yet" in quality_res.json()["detail"].lower()


def test_trigger_pipeline_run(client):
    """Triggers a pipeline run for an uploaded dataset."""
    csv_content = b"id,val\n1,10\n"
    files = {"file": ("data.csv", io.BytesIO(csv_content), "text/csv")}
    res = client.post("/api/datasets/upload", data={"name": "Data"}, files=files)
    dataset_id = res.json()["id"]

    run_res = client.post(f"/api/datasets/{dataset_id}/runs")
    assert run_res.status_code == 201
    run_data = run_res.json()
    assert run_data["dataset_id"] == dataset_id
    assert run_data["status"] in ("queued", "running", "failed", "success")
    assert len(run_data["task_logs"]) == 6

    run_id = run_data["id"]

    # Test retry endpoint
    retry_res = client.post(f"/api/runs/{run_id}/retry")
    assert retry_res.status_code == 200
    assert retry_res.json()["status"] == "queued"

    # List runs
    list_runs_res = client.get("/api/runs")
    assert list_runs_res.status_code == 200
    assert list_runs_res.json()["total"] >= 1
