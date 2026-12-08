import pytest
from fastapi import status

from app.core.errors import ConfigurationError
from app.database import connection


class FakeConnection:
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, statement):
        return None


class FakeEngine:
    def connect(self):
        return FakeConnection()


class BrokenEngine:
    def connect(self):
        raise RuntimeError("connection failed")


def test_health_reports_not_configured_when_no_database_url(client):
    response = client.get("/api/v1/health")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"]["status"] == "not_configured"
    assert data["database"]["checked"] is False


def test_health_reports_healthy_after_real_sql_query(client, monkeypatch, clear_settings_cache):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@localhost/fake")
    monkeypatch.setattr(connection, "get_engine", lambda: FakeEngine())

    response = client.get("/api/v1/health")

    assert response.status_code == status.HTTP_200_OK
    assert response.json()["database"] == {
        "status": "healthy",
        "checked": True,
        "detail": "SELECT 1 succeeded via SQLAlchemy.",
    }


def test_health_returns_503_when_database_unavailable(client, monkeypatch, clear_settings_cache):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@localhost/fake")
    monkeypatch.setattr(connection, "get_engine", lambda: BrokenEngine())

    response = client.get("/api/v1/health")

    assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert response.json()["status"] == "error"
    assert response.json()["database"]["status"] == "unhealthy"
    assert response.json()["database"]["checked"] is True


def test_get_engine_requires_database_url():
    with pytest.raises(ConfigurationError, match="DATABASE_URL"):
        connection.get_engine()


def test_get_migration_url_requires_configuration():
    with pytest.raises(ConfigurationError, match="DATABASE_URL_UNPOOLED"):
        connection.get_migration_url()


def test_postgres_url_is_normalized_to_psycopg3():
    assert connection.normalize_database_url("postgresql://u:p@h/db") == (
        "postgresql+psycopg://u:p@h/db"
    )
    assert connection.normalize_database_url("postgres://u:p@h/db") == (
        "postgresql+psycopg://u:p@h/db"
    )
