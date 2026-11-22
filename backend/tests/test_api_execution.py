import io
import pytest


def test_process_dataset_end_to_end(client):
    """Tests end-to-end processing of a dataset through all enabled pipelines."""
    # Create dataset with missing value, duplicate row, whitespace, and outlier
    csv_data = (
        "id,name,gender,salary,date\n"
        "1, Alice ,m,50000,2023-01-01\n"
        "2,Bob,f,,2023-01-02\n"  # missing salary
        "3,Charlie,m,1000000,2023-01-03\n"  # outlier salary
        "3,Charlie,m,1000000,2023-01-03\n"  # duplicate
    ).encode("utf-8")

    files = {"file": ("employees.csv", io.BytesIO(csv_data), "text/csv")}
    ds_resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Employees"}).json()
    dataset_id = ds_resp["id"]

    # Trigger process
    proc_resp = client.post(f"/api/datasets/{dataset_id}/process")
    if proc_resp.status_code != 200:
        print("ERROR BODY:", proc_resp.text)
    assert proc_resp.status_code == 200
    run_data = proc_resp.json()
    assert run_data["status"] == "completed"
    assert run_data["execution_duration"] is not None
    assert len(run_data["details"]) == 6  # 6 registered pipelines executed
    run_id = run_data["id"]

    # Verify run listing
    runs_resp = client.get("/api/runs")
    assert runs_resp.status_code == 200
    assert runs_resp.json()["total"] >= 1

    # Verify dataset runs
    ds_runs = client.get(f"/api/datasets/{dataset_id}/runs")
    assert ds_runs.status_code == 200
    assert ds_runs.json()["total"] == 1

    # Verify processed download
    proc_dl = client.get(f"/api/datasets/{dataset_id}/download/processed")
    assert proc_dl.status_code == 200
    assert len(proc_dl.content) > 0
