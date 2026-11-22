import pytest


def test_list_and_get_pipelines(client):
    """Tests that all 6 foundational pipelines are seeded and retrievable."""
    resp = client.get("/api/pipelines")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 6

    module_names = [p["module_name"] for p in data["items"]]
    assert "missing_values" in module_names
    assert "duplicates" in module_names
    assert "data_types" in module_names
    assert "outliers" in module_names
    assert "standardization" in module_names
    assert "validation" in module_names

    # Test GET single pipeline
    first_id = data["items"][0]["id"]
    get_res = client.get(f"/api/pipelines/{first_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == first_id


def test_toggle_pipeline(client):
    """Tests enabling/disabling a pipeline and updating configuration."""
    pipelines = client.get("/api/pipelines").json()["items"]
    target_p = pipelines[0]
    p_id = target_p["id"]

    # Toggle to disabled
    resp = client.put(f"/api/pipelines/{p_id}/toggle", json={"enabled": False})
    assert resp.status_code == 200
    assert resp.json()["enabled"] is False

    # Toggle back to enabled
    resp2 = client.put(f"/api/pipelines/{p_id}/toggle", json={"enabled": True})
    assert resp2.status_code == 200
    assert resp2.json()["enabled"] is True
