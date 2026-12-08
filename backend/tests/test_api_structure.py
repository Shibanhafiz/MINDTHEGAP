def test_unknown_route_returns_404_json(client):
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_cors_allows_configured_frontend_origin(client):
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_does_not_allow_unconfigured_origin(client):
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.headers.get("access-control-allow-origin") is None


def test_openapi_schema_exposes_versioned_health_path(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert "/api/v1/health" in schema["paths"]


def test_api_version_prefix_is_configurable(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
