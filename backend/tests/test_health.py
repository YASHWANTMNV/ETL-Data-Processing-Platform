def test_health_check(client):
    """Tests the /api/health endpoint."""
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert "status" in data
    assert "database" in data
    assert "storage" in data


def test_root_endpoint(client):
    """Tests the root metadata endpoint."""
    resp = client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["service"] == "ETL Data Processing Platform"
    assert "documentation" in data
