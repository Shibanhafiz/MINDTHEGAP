from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .errors import ConfigurationError

_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_ROOT_NEON_ENV = _PROJECT_ROOT / ".env.local"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(_ROOT_NEON_ENV), ".env"],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Mind the Gap AI API"
    app_version: str = "0.2.0"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    host: str = "127.0.0.1"
    port: int = 8000

    database_url: str = ""
    database_url_unpooled: str = ""

    jwt_secret: str = ""
    jwt_issuer: str = "mind-the-gap-ai"
    jwt_audience: str = "mind-the-gap-ai-api"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_days: int = 7
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    csrf_secret: str = ""
    csrf_cookie_name: str = "mtg_csrf_token"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    github_api_base_url: str = "https://api.github.com"

    @field_validator("database_url", "database_url_unpooled")
    @classmethod
    def validate_database_url(cls, value):
        if value and not value.startswith(("postgresql://", "postgres://")):
            raise ValueError("DATABASE_URL must be a PostgreSQL connection string")
        return value

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value):
        if value and not value.startswith(("http://", "https://")):
            raise ValueError("SUPABASE_URL must start with http:// or https://")
        return value

    @field_validator("environment")
    @classmethod
    def validate_environment(cls, value):
        allowed = {"development", "test", "production"}
        if value not in allowed:
            raise ValueError(f"ENVIRONMENT must be one of: {', '.join(sorted(allowed))}")
        return value

    @field_validator("cookie_samesite")
    @classmethod
    def validate_samesite(cls, value):
        if value not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE must be lax, strict, or none")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_database_configured(self) -> bool:
        return bool(self.database_url)

    @property
    def is_migration_url_configured(self) -> bool:
        return bool(self.database_url_unpooled)

    @property
    def is_jwt_configured(self) -> bool:
        return bool(self.jwt_secret)

    @property
    def is_csrf_configured(self) -> bool:
        return bool(self.csrf_secret)

    @property
    def supabase_jwt_issuer(self):
        if not self.supabase_url:
            return None
        return f"{self.supabase_url.rstrip('/')}/auth/v1"

    @property
    def is_supabase_configured(self):
        return bool(self.supabase_url and self.supabase_anon_key)

    @property
    def is_service_role_configured(self):
        return bool(self.supabase_url and self.supabase_service_role_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


def validate_cors_for_production(settings: Settings) -> None:
    if settings.environment == "production" and "*" in settings.cors_origin_list:
        raise ConfigurationError(
            "CORS_ORIGINS must not contain '*' when ENVIRONMENT=production. "
            "List the exact frontend origins instead."
        )


# Minimum length for shared secrets in production. Never log or echo the value.
MIN_SECRET_LENGTH = 32


def validate_production_security(settings: Settings) -> None:
    if settings.environment == "production":
        if "*" in settings.cors_origin_list:
            raise ConfigurationError(
                "CORS_ORIGINS must not contain '*' when ENVIRONMENT=production."
            )
        if not settings.cookie_secure:
            raise ConfigurationError("COOKIE_SECURE must be true in production.")
        if not settings.is_database_configured:
            raise ConfigurationError("DATABASE_URL must be set in production.")
        if not settings.is_jwt_configured or not settings.is_csrf_configured:
            raise ConfigurationError("JWT_SECRET and CSRF_SECRET must be set in production.")
        if len(settings.jwt_secret) < MIN_SECRET_LENGTH:
            raise ConfigurationError(
                f"JWT_SECRET must be at least {MIN_SECRET_LENGTH} characters in production."
            )
        if len(settings.csrf_secret) < MIN_SECRET_LENGTH:
            raise ConfigurationError(
                f"CSRF_SECRET must be at least {MIN_SECRET_LENGTH} characters in production."
            )
