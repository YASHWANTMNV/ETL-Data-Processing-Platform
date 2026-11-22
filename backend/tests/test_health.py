def test_health_check_endpoint(client):
    """Validates that the /api/health endpoint returns structured service status."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "services" in data
    assert "fastapi" in data["services"]
    assert "supabase_postgres" in data["services"]
    assert "supabase_storage" in data["services"]
    assert "etl_worker" in data["services"]


def test_root_endpoint(client):
    """Validates root endpoint service info."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "service" in data
    assert "health_check" in data
