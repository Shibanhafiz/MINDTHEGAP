import pytest
from pydantic import ValidationError

from app.core.config import Settings, validate_cors_for_production
from app.core.errors import ConfigurationError
from app.main import create_app


def test_settings_load_with_defaults():
    settings = Settings()
    assert settings.api_v1_prefix == "/api/v1"
    assert settings.environment in ("development", "test", "production")


def test_cors_origins_parsed_from_comma_separated_string():
    settings = Settings(cors_origins="http://localhost:5173, http://127.0.0.1:5173")
    assert settings.cors_origin_list == ["http://localhost:5173", "http://127.0.0.1:5173"]


def test_cors_origin_list_defaults_to_local_frontend():
    settings = Settings()
    assert settings.cors_origin_list == ["http://localhost:5173"]


def test_production_rejects_wildcard_cors():
    settings = Settings(environment="production", cors_origins="*")
    with pytest.raises(ConfigurationError):
        validate_cors_for_production(settings)


def test_create_app_rejects_production_wildcard_cors(monkeypatch, clear_settings_cache):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("CORS_ORIGINS", "*")
    with pytest.raises(ConfigurationError):
        create_app()


def test_invalid_environment_rejected():
    with pytest.raises(ValidationError):
        Settings(environment="staging")


def test_database_url_must_be_postgres():
    with pytest.raises(ValidationError):
        Settings(database_url="http://not-a-database")


def test_database_configuration_flags():
    settings = Settings(database_url="postgresql://u:p@h/db", database_url_unpooled="")
    assert settings.is_database_configured is True
    assert settings.is_migration_url_configured is False


def test_jwt_issuer_derived_from_legacy_supabase_url():
    settings = Settings(supabase_url="https://abc123.supabase.co")
    assert settings.supabase_jwt_issuer == "https://abc123.supabase.co/auth/v1"


def test_service_role_flag_requires_service_key():
    settings = Settings(
        supabase_url="https://abc.supabase.co",
        supabase_anon_key="anon",
        supabase_service_role_key="",
        jwt_secret="",
    )
    assert settings.is_supabase_configured is True
    assert settings.is_service_role_configured is False
    assert settings.is_jwt_configured is False
