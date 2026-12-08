import hashlib
import io
from pathlib import Path


def _upload_csv(client, csv_text: str, name: str) -> dict:
    files = {"file": (f"{name}.csv", io.BytesIO(csv_text.encode("utf-8")), "text/csv")}
    resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": name})
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def test_quality_rules_crud_and_validation(client):
    """Test creating, updating, filtering, deleting rules and rejecting invalid rule configurations."""
    ds = _upload_csv(client, "id,age,email\n1,25,a@test.com\n2,30,b@test.com\n", "RulesCrudDS")
    dataset_id = ds["id"]

    # Create valid dataset rule
    create_resp = client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Valid Age Range",
            "column_name": "age",
            "rule_type": "RANGE",
            "rule_config": {"min": 18, "max": 99},
            "severity": "CRITICAL",
            "enabled": True,
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    rule_id = create_resp.json()["rule_id"]

    # Create global reusable rule
    global_resp = client.post(
        "/api/quality-rules",
        json={
            "dataset_id": None,
            "rule_name": "Global ID Not Null",
            "column_name": "id",
            "rule_type": "NOT_NULL",
            "rule_config": {},
            "severity": "WARNING",
        },
    )
    assert global_resp.status_code == 201

    # Invalid rule_config rejections (HTTP 400)
    assert (
        client.post(
            "/api/quality-rules",
            json={
                "dataset_id": dataset_id,
                "rule_name": "Bad Range",
                "column_name": "age",
                "rule_type": "RANGE",
                "rule_config": {"min": 100, "max": 10},
                "severity": "CRITICAL",
            },
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/quality-rules",
            json={
                "dataset_id": dataset_id,
                "rule_name": "Bad Regex",
                "column_name": "email",
                "rule_type": "REGEX",
                "rule_config": {"pattern": "[unclosed"},
                "severity": "WARNING",
            },
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/quality-rules",
            json={
                "dataset_id": dataset_id,
                "rule_name": "Empty Allowed Values",
                "column_name": "email",
                "rule_type": "ALLOWED_VALUES",
                "rule_config": {"allowed_values": []},
                "severity": "INFO",
            },
        ).status_code
        == 400
    )

    # Filter rules by dataset_id, severity, search
    list_resp = client.get(f"/api/quality-rules?dataset_id={dataset_id}&severity=CRITICAL")
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    # Update & toggle enabled flag
    upd = client.put(f"/api/quality-rules/{rule_id}", json={"enabled": False, "severity": "WARNING"})
    assert upd.status_code == 200
    assert upd.json()["enabled"] is False
    assert upd.json()["severity"] == "WARNING"

    # Delete rule
    del_resp = client.delete(f"/api/quality-rules/{rule_id}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/quality-rules/{rule_id}").status_code == 404


def test_all_eight_rule_types_execution_and_failure_samples(client):
    """Verify all 8 rule types execute read-only, compute pass/fail counts, and export failed records."""
    csv_text = (
        "id,name,age,email,score,code,status,joined_at\n"
        "1,Alice,25,alice@example.com,88.5,A12,active,2024-01-01\n"
        "2,,15,bad-email,105.0,Z,unknown,not-a-date\n"
        "2,Bob,35,bob@example.com,92.0,TOOLONGCODE,inactive,2024-05-10\n"
        "4,Charlie,200,charlie@example.com,75.0,B22,active,2024-06-15\n"
    )
    ds = _upload_csv(client, csv_text, "EightRuleDataset")
    dataset_id = ds["id"]
    raw_path = Path(ds["raw_file_path"])
    before_hash = hashlib.sha256(raw_path.read_bytes()).hexdigest()

    rules_specs = [
        ("Name Required", "name", "NOT_NULL", {}, "CRITICAL", True),
        ("Unique ID", "id", "UNIQUE", {}, "CRITICAL", True),
        ("Adult Age Range", "age", "RANGE", {"min": 18, "max": 120}, "WARNING", True),
        (
            "Valid Email Format",
            "email",
            "REGEX",
            {"pattern": r"^[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9-.]+$"},
            "CRITICAL",
            True,
        ),
        ("Joined Date Type", "joined_at", "DATA_TYPE", {"expected_type": "datetime"}, "WARNING", True),
        ("Code Min Length", "code", "MIN_LENGTH", {"min_length": 2}, "INFO", True),
        ("Code Max Length", "code", "MAX_LENGTH", {"max_length": 5}, "INFO", True),
        (
            "Allowed Statuses",
            "status",
            "ALLOWED_VALUES",
            {"allowed_values": ["active", "inactive"]},
            "WARNING",
            True,
        ),
        ("Disabled Rule Should Skip", "score", "RANGE", {"min": 0, "max": 50}, "CRITICAL", False),
    ]

    for rname, col, rtype, cfg, sev, enabled in rules_specs:
        r = client.post(
            "/api/quality-rules",
            json={
                "dataset_id": dataset_id,
                "rule_name": rname,
                "column_name": col,
                "rule_type": rtype,
                "rule_config": cfg,
                "severity": sev,
                "enabled": enabled,
            },
        )
        assert r.status_code == 201, r.text

    exec_resp = client.post(
        f"/api/datasets/{dataset_id}/quality-check",
        json={"target_type": "raw"},
    )
    assert exec_resp.status_code == 200, exec_resp.text
    check = exec_resp.json()
    assert check["total_rules"] == 8  # disabled rule excluded
    assert check["successful_rules"] == 8
    assert check["assessment_status"] == "ASSESSED"

    by_type = {res["rule_type"]: res for res in check["results"]}
    assert by_type["NOT_NULL"]["failed_count"] == 1  # row 2 name blank
    assert by_type["UNIQUE"]["failed_count"] == 2  # both id=2 rows fail unique
    assert by_type["RANGE"]["failed_count"] == 2  # age 15 and 200
    assert by_type["REGEX"]["failed_count"] == 1  # bad-email
    assert by_type["DATA_TYPE"]["failed_count"] == 1  # not-a-date
    assert by_type["MIN_LENGTH"]["failed_count"] == 1  # Z (len 1)
    assert by_type["MAX_LENGTH"]["failed_count"] == 1  # TOOLONGCODE (len 11)
    assert by_type["ALLOWED_VALUES"]["failed_count"] == 1  # unknown

    # Failure inspection & CSV download
    range_result_id = by_type["RANGE"]["result_id"]
    insp = client.get(f"/api/quality-results/{range_result_id}/failures")
    assert insp.status_code == 200
    assert insp.json()["failed_count"] == 2
    assert len(insp.json()["samples"]) == 2

    csv_dl = client.get(f"/api/quality-results/{range_result_id}/failures?format=csv")
    assert csv_dl.status_code == 200
    assert len(csv_dl.text.strip().splitlines()) == 3  # header + 2 failures

    # Raw file strictly unmodified
    assert hashlib.sha256(raw_path.read_bytes()).hexdigest() == before_hash


def test_quality_check_missing_column_and_empty_dataset_graceful(client):
    """Missing column yields execution_status='error'; empty dataset yields NOT_ASSESSED without crashing."""
    ds_missing = _upload_csv(client, "id,name\n1,Alice\n2,Bob\n", "MissingColDS")
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": ds_missing["id"],
            "rule_name": "Missing Column Check",
            "column_name": "non_existent_column",
            "rule_type": "NOT_NULL",
            "severity": "CRITICAL",
        },
    )
    resp = client.post(f"/api/datasets/{ds_missing['id']}/quality-check", json={"target_type": "raw"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["failed_execution_rules"] == 1
    assert body["assessment_status"] == "ASSESSMENT_ERROR"
    assert body["overall_score"] is None
    assert body["results"][0]["execution_status"] == "error"

    # Empty 0-row dataset
    ds_empty = _upload_csv(client, "id,name\n", "EmptyQualityDS")
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": ds_empty["id"],
            "rule_name": "Empty Check",
            "column_name": "id",
            "rule_type": "NOT_NULL",
            "severity": "CRITICAL",
        },
    )
    empty_resp = client.post(f"/api/datasets/{ds_empty['id']}/quality-check", json={"target_type": "raw"})
    assert empty_resp.status_code == 200
    empty_body = empty_resp.json()
    assert empty_body["total_records_evaluated"] == 0
    assert empty_body["assessment_status"] == "NOT_ASSESSED"
    assert empty_body["overall_score"] is None
