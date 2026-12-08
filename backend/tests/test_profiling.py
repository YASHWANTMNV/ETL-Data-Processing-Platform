import hashlib
import io
import json
from pathlib import Path

import pandas as pd


def _upload_csv(client, csv_text: str, name: str, filename: str = "data.csv") -> dict:
    files = {"file": (filename, io.BytesIO(csv_text.encode("utf-8")), "text/csv")}
    resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": name})
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def test_profile_csv_comprehensive_and_non_destructive(client):
    """Profile CSV with numeric, categorical, date, constant, empty, mixed types and candidate PKs."""
    csv_text = (
        "emp_id,department,salary,hire_date,constant_col,empty_col,mixed_age\n"
        "101,Engineering,100000,2021-01-15,ACTIVE,,30\n"
        "102,Engineering,120000,2022-03-10,ACTIVE,,28\n"
        "103,Sales,,2020-07-01,ACTIVE,,invalid_age\n"
        "104,Sales,80000,2023-11-20,ACTIVE,,35\n"
        "105,HR,90000,2024-02-05,ACTIVE,,40\n"
        "106,HR,110000,2021-08-19,ACTIVE,,25\n"
    )
    ds = _upload_csv(client, csv_text, "Profiling Sample", "profiling_sample.csv")
    dataset_id = ds["id"]
    raw_path = Path(ds["raw_file_path"])
    before_hash = hashlib.sha256(raw_path.read_bytes()).hexdigest()

    resp = client.post(f"/api/datasets/{dataset_id}/profile", json={"profile_type": "raw"})
    assert resp.status_code == 201, resp.text
    profile = resp.json()

    assert profile["dataset_id"] == dataset_id
    assert profile["profile_type"] == "raw"
    assert profile["total_rows"] == 6
    assert profile["total_columns"] == 7
    assert profile["duplicate_rows"] == 0
    assert profile["empty_columns_count"] == 1
    assert profile["constant_columns_count"] == 1
    assert profile["sampled"] is False
    assert "emp_id" in profile["profile_summary"]["candidate_primary_keys"]

    cols_by_name = {c["column_name"]: c for c in profile["column_profiles"]}

    # Numeric assertions + non-null stats
    salary = cols_by_name["salary"]
    assert salary["inferred_type"] == "integer"
    assert salary["null_count"] == 1
    assert salary["mean_value"] == 100000.0
    assert salary["median_value"] == 100000.0
    assert salary["q1_value"] is not None
    assert salary["q3_value"] is not None
    assert len(salary["additional_stats"]["histogram"]) >= 1

    # Text/categorical MUST NOT compute numeric mean/median/std/quartiles
    dept = cols_by_name["department"]
    assert dept["inferred_type"] in ("categorical", "string")
    assert dept["mean_value"] is None
    assert dept["median_value"] is None
    assert dept["std_deviation"] is None
    assert dept["q1_value"] is None
    assert dept["q3_value"] is None
    assert len(dept["additional_stats"]["top_values"]) == 3

    # Datetime stats
    hire = cols_by_name["hire_date"]
    assert hire["inferred_type"] == "datetime"
    assert hire["mean_value"] is None
    assert hire["additional_stats"]["date_range_days"] > 1000

    # Mixed type / invalid pattern detection
    mixed = cols_by_name["mixed_age"]
    assert mixed["additional_stats"]["invalid_pattern_count"] == 1
    assert "invalid_age" in mixed["additional_stats"]["invalid_pattern_samples"]

    # Constant & empty
    assert cols_by_name["constant_col"]["is_constant"] is True
    assert cols_by_name["empty_col"]["inferred_type"] == "empty"

    # Source file untouched
    after_hash = hashlib.sha256(raw_path.read_bytes()).hexdigest()
    assert after_hash == before_hash


def test_profile_excel_dataset_and_composite_keys(client):
    """Profile XLSX dataset and verify composite candidate key suggestion."""
    df = pd.DataFrame(
        {
            "region": ["North", "North", "South", "South"],
            "year": [2024, 2025, 2024, 2025],
            "revenue": [100.5, 100.5, 95.0, 140.25],
            "flag": [True, False, True, False],
        }
    )
    buf = io.BytesIO()
    df.to_excel(buf, index=False, engine="openpyxl")
    buf.seek(0)

    files = {
        "file": (
            "sales.xlsx",
            buf,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
    ds_resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Excel Sales"})
    assert ds_resp.status_code in (200, 201), ds_resp.text
    dataset_id = ds_resp.json()["id"]

    prof_resp = client.post(f"/api/datasets/{dataset_id}/profile")
    assert prof_resp.status_code == 201, prof_resp.text
    profile = prof_resp.json()

    assert profile["total_rows"] == 4
    assert profile["total_columns"] == 4
    assert profile["profile_summary"]["candidate_primary_keys"] == []
    assert ["region", "year"] in profile["profile_summary"]["composite_key_suggestions"] or [
        "year",
        "region",
    ] in profile["profile_summary"]["composite_key_suggestions"]

    cols = {c["column_name"]: c for c in profile["column_profiles"]}
    assert cols["revenue"]["inferred_type"] == "float"
    assert cols["flag"]["inferred_type"] == "boolean"


def test_profile_raw_vs_processed_comparison_history_filter_and_downloads(client):
    """Test raw vs processed comparison, profile history, column filters, and JSON/CSV downloads."""
    csv_text = (
        "id,name,gender,salary,date\n"
        "1, Alice ,m,50000,2023-01-01\n"
        "2,Bob,f,,2023-01-02\n"
        "3,Charlie,m,60000,2023-01-03\n"
        "3,Charlie,m,60000,2023-01-03\n"
    )
    ds = _upload_csv(client, csv_text, "RawVsProcessed", "compare.csv")
    dataset_id = ds["id"]

    # Profile raw before ETL
    raw_resp = client.post(f"/api/datasets/{dataset_id}/profile", json={"profile_type": "raw"})
    assert raw_resp.status_code == 201
    raw_profile = raw_resp.json()
    assert raw_profile["duplicate_rows"] == 1

    # Run ETL pipeline
    proc_run = client.post(f"/api/datasets/{dataset_id}/process")
    assert proc_run.status_code == 200
    run_id = proc_run.json()["id"]

    # Profile processed after ETL
    proc_resp = client.post(
        f"/api/datasets/{dataset_id}/profile",
        json={"profile_type": "processed", "run_id": run_id},
    )
    assert proc_resp.status_code == 201
    proc_profile = proc_resp.json()
    assert proc_profile["duplicate_rows"] == 0
    assert proc_profile["run_id"] == run_id

    # Compare raw vs processed
    cmp_resp = client.post(
        "/api/profiles/compare",
        json={
            "baseline_profile_id": raw_profile["profile_id"],
            "comparison_profile_id": proc_profile["profile_id"],
        },
    )
    assert cmp_resp.status_code == 200, cmp_resp.text
    cmp_data = cmp_resp.json()
    assert cmp_data["comparable"] is True
    assert cmp_data["dataset_deltas"]["duplicate_rows_delta"] == -1
    assert len(cmp_data["column_comparisons"]) == 5

    # History listing & pagination
    hist_resp = client.get(f"/api/datasets/{dataset_id}/profiles?page=1&page_size=10")
    assert hist_resp.status_code == 200
    assert hist_resp.json()["total"] == 2

    # Column filter
    col_filter = client.get(
        f"/api/profiles/{raw_profile['profile_id']}/columns?inferred_type=integer&search=sal"
    )
    assert col_filter.status_code == 200
    assert col_filter.json()["total"] == 1
    assert col_filter.json()["columns"][0]["column_name"] == "salary"

    # JSON & CSV downloads
    dl_json = client.get(f"/api/profiles/{raw_profile['profile_id']}/download?format=json")
    assert dl_json.status_code == 200
    parsed_json = json.loads(dl_json.content.decode("utf-8"))
    assert parsed_json["profile_id"] == raw_profile["profile_id"]

    dl_csv = client.get(f"/api/profiles/{raw_profile['profile_id']}/download?format=csv")
    assert dl_csv.status_code == 200
    csv_lines = dl_csv.text.strip().splitlines()
    assert len(csv_lines) == 6  # header + 5 columns


def test_profile_empty_dataset_and_missing_file_errors(client):
    """Test zero-row CSV profiling succeeds gracefully and missing files/datasets return 404."""
    # Header-only empty CSV
    ds = _upload_csv(client, "col_a,col_b\n", "EmptyHeaderDataset", "empty_rows.csv")
    resp = client.post(f"/api/datasets/{ds['id']}/profile")
    assert resp.status_code == 201
    data = resp.json()
    assert data["total_rows"] == 0
    assert data["total_columns"] == 2

    # Requesting processed profile before ETL run returns 400
    proc_err = client.post(f"/api/datasets/{ds['id']}/profile", json={"profile_type": "processed"})
    assert proc_err.status_code == 400

    # Missing raw file on disk returns 404
    Path(ds["raw_file_path"]).unlink()
    missing_file_err = client.post(f"/api/datasets/{ds['id']}/profile", json={"profile_type": "raw"})
    assert missing_file_err.status_code == 404

    # Missing dataset ID returns 404
    not_found = client.post("/api/datasets/non-existent-id/profile")
    assert not_found.status_code == 404
