def test_health_check_endpoint(client):
    """Validates that the /api/health endpoint returns structured service status."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "services" in data
    assert "mysql" in data["services"]
    assert "supabase_storage" in data["services"]
    assert "airflow" in data["services"]


def test_root_endpoint(client):
    """Validates root endpoint service info."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "service" in data
    assert "health_check" in data
