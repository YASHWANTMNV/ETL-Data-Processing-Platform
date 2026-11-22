import io
import pytest


def test_reports_and_transformation_logs(client):
    """Tests retrieving reports, downloading JSON/CSV, and viewing transformation logs."""
    csv_data = b"id,val,category\n1,10,a\n2,,b\n3,30,c"
    files = {"file": ("data.csv", io.BytesIO(csv_data), "text/csv")}
    ds_resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Data"}).json()
    dataset_id = ds_resp["id"]

    # Process dataset
    proc_resp = client.post(f"/api/datasets/{dataset_id}/process").json()
    run_id = proc_resp["id"]

    # List reports
    rep_list = client.get("/api/reports")
    assert rep_list.status_code == 200
    assert rep_list.json()["total"] >= 1

    # Get single report
    rep = client.get(f"/api/reports/{run_id}")
    assert rep.status_code == 200
    report_data = rep.json()
    assert report_data["run_id"] == run_id
    assert report_data["missing_values_detected"] > 0

    # Download JSON report
    dl_json = client.get(f"/api/reports/{run_id}/download")
    assert dl_json.status_code == 200
    assert dl_json.headers["content-type"] == "application/json"

    # Download CSV transformations
    dl_csv = client.get(f"/api/reports/{run_id}/download/csv")
    assert dl_csv.status_code == 200
    assert "dataset_id,run_id,column_name" in dl_csv.text

    # Get transformation logs
    logs_res = client.get(f"/api/reports/{run_id}/transformations")
    assert logs_res.status_code == 200
    logs = logs_res.json()
    assert len(logs) > 0
    assert any(log["column_name"] == "val" for log in logs)
