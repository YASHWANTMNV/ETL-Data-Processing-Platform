import io
import json


def _upload_csv(client, csv_text: str, name: str) -> dict:
    files = {"file": (f"{name}.csv", io.BytesIO(csv_text.encode("utf-8")), "text/csv")}
    resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": name})
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def test_weighted_scoring_math_and_unassessed_states(client):
    """Verify CRITICAL=3, WARNING=2, INFO=1 weighted math, zero-rule NOT_ASSESSED, and reproducibility."""
    csv_text = (
        "id,age,note\n"
        "1,25,ok\n"
        "2,30,ok\n"
        "3,35,ok\n"
        "4,40,ok\n"
    )
    ds = _upload_csv(client, csv_text, "WeightedMathDS")
    dataset_id = ds["id"]

    # 1. Before running quality checks -> explicit NOT_ASSESSED, NEVER 100
    initial_score = client.get(f"/api/datasets/{dataset_id}/quality-score")
    assert initial_score.status_code == 200
    assert initial_score.json()["assessment_status"] == "NOT_ASSESSED"
    assert initial_score.json()["overall_score"] is None

    # 2. Running quality check with 0 applicable rules -> NOT_ASSESSED, score None
    zero_check = client.post(
        f"/api/datasets/{dataset_id}/quality-check",
        json={"target_type": "raw", "include_global_rules": False},
    )
    assert zero_check.status_code == 200
    assert zero_check.json()["assessment_status"] == "NOT_ASSESSED"
    assert zero_check.json()["overall_score"] is None

    # 3. Create CRITICAL rule failing 2/4 rows (50% pass) + INFO rule passing 4/4 rows (100% pass)
    # Expected weighted score = (3 * 50 + 1 * 100) / (3 + 1) = 250 / 4 = 62.5
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Age <= 30 Critical",
            "column_name": "age",
            "rule_type": "RANGE",
            "rule_config": {"min": 0, "max": 30},
            "severity": "CRITICAL",
        },
    )
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Note Required Info",
            "column_name": "note",
            "rule_type": "NOT_NULL",
            "severity": "INFO",
        },
    )
    # Add an errored rule targeting missing column -> must be excluded from denominator
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Errored Missing Col",
            "column_name": "ghost_column",
            "rule_type": "NOT_NULL",
            "severity": "WARNING",
        },
    )

    run1 = client.post(f"/api/datasets/{dataset_id}/quality-check", json={"target_type": "raw"})
    assert run1.status_code == 200
    data1 = run1.json()
    assert data1["assessment_status"] == "ASSESSED"
    assert data1["overall_score"] == 62.5
    assert data1["failed_execution_rules"] == 1

    # Reproducibility check
    run2 = client.post(f"/api/datasets/{dataset_id}/quality-check", json={"target_type": "raw"})
    assert run2.status_code == 200
    assert run2.json()["overall_score"] == 62.5

    # Quality score summary & critical failures check
    score_resp = client.get(f"/api/datasets/{dataset_id}/quality-score")
    assert score_resp.status_code == 200
    sbody = score_resp.json()
    assert sbody["overall_score"] == 62.5
    assert len(sbody["critical_failures"]) == 1
    assert sbody["critical_failures"][0]["rule_name"] == "Age <= 30 Critical"


def test_full_end_to_end_intelligence_flow_profile_rules_etl_compare_insights_report(client):
    """End-to-end flow: Upload -> Profile -> Rules -> Score -> ETL -> Processed Check -> Score Gain -> Insights -> Report."""
    dirty_csv = (
        "id,name,gender,salary,date\n"
        "1,Alice,f,50000,2024-01-01\n"
        "2,Bob,m,,2024-01-02\n"
        "2,Bob,m,,2024-01-02\n"
        "3,Charlie,m,60000,2024-01-03\n"
    )
    ds = _upload_csv(client, dirty_csv, "E2EIntelligenceDS")
    dataset_id = ds["id"]

    # Step 1: Profile raw
    p_raw = client.post(f"/api/datasets/{dataset_id}/profile", json={"profile_type": "raw"})
    assert p_raw.status_code == 201
    assert p_raw.json()["duplicate_rows"] == 1

    # Step 2: Create quality rules
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Unique ID",
            "column_name": "id",
            "rule_type": "UNIQUE",
            "severity": "CRITICAL",
        },
    )
    client.post(
        "/api/quality-rules",
        json={
            "dataset_id": dataset_id,
            "rule_name": "Salary Populated",
            "column_name": "salary",
            "rule_type": "NOT_NULL",
            "severity": "WARNING",
        },
    )

    # Step 3: Execute rules on raw (id=2 dup + missing salary -> score < 100)
    raw_check = client.post(f"/api/datasets/{dataset_id}/quality-check", json={"target_type": "raw"})
    assert raw_check.status_code == 200
    raw_assess = raw_check.json()
    assert raw_assess["overall_score"] == 50.0  # CRITICAL=50%, WARNING=50%

    # Step 4: Run existing ETL pipelines (cleans nulls and removes duplicates)
    etl_run = client.post(f"/api/datasets/{dataset_id}/process")
    assert etl_run.status_code == 200
    run_id = etl_run.json()["id"]

    # Step 5: Profile processed and check rules on processed
    p_proc = client.post(
        f"/api/datasets/{dataset_id}/profile",
        json={"profile_type": "processed", "run_id": run_id},
    )
    assert p_proc.status_code == 201
    proc_check = client.post(
        f"/api/datasets/{dataset_id}/quality-check",
        json={"target_type": "processed", "run_id": run_id},
    )
    assert proc_check.status_code == 200
    proc_assess = proc_check.json()
    assert proc_assess["overall_score"] == 100.0

    # Step 6: Historical trend & Assessment comparison
    hist = client.get(f"/api/datasets/{dataset_id}/quality-history")
    assert hist.status_code == 200
    assert hist.json()["total"] == 2

    cmp_resp = client.get(
        f"/api/quality-assessments/compare?baseline_id={raw_assess['assessment_id']}&comparison_id={proc_assess['assessment_id']}"
    )
    assert cmp_resp.status_code == 200
    assert cmp_resp.json()["score_delta"] == 50.0

    # Step 7: Deterministic Insights & Recommendations
    ins_resp = client.get(f"/api/datasets/{dataset_id}/quality-insights")
    assert ins_resp.status_code == 200
    ins_data = ins_resp.json()
    assert ins_data["overall_score"] == 100.0
    assert any(i["category"] == "post_etl" for i in ins_data["insights"])

    # Step 8: Download quality reports (JSON + CSV)
    rep_json = client.get(f"/api/datasets/{dataset_id}/quality-report?format=json")
    assert rep_json.status_code == 200
    parsed_rep = json.loads(rep_json.content.decode("utf-8"))
    assert parsed_rep["quality_score"]["overall_score"] == 100.0

    rep_csv = client.get(f"/api/datasets/{dataset_id}/quality-report?format=csv")
    assert rep_csv.status_code == 200
    assert "OVERALL_SCORE" in rep_csv.text
