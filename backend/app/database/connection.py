from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.errors import ConfigurationError

_app_engine: Engine | None = None
_session_factory: sessionmaker | None = None


def normalize_database_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def get_engine() -> Engine:
    global _app_engine
    if _app_engine is not None:
        return _app_engine

    settings = get_settings()
    if not settings.database_url:
        raise ConfigurationError(
            "DATABASE_URL is not set. Configure it in the backend environment "
            "or in the project-level .env.local file."
        )

    _app_engine = create_engine(
        normalize_database_url(settings.database_url),
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        pool_recycle=300,
    )
    return _app_engine


def get_session_factory() -> sessionmaker:
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(bind=get_engine(), expire_on_commit=False)
    return _session_factory


def get_session():
    return get_session_factory()()


def dispose_engine() -> None:
    global _app_engine, _session_factory
    if _app_engine is not None:
        _app_engine.dispose()
    _app_engine = None
    _session_factory = None


def get_migration_url() -> str:
    settings = get_settings()
    url = settings.database_url_unpooled or settings.database_url
    if not url:
        raise ConfigurationError(
            "No PostgreSQL URL is configured. Set DATABASE_URL_UNPOOLED for migrations."
        )
    return normalize_database_url(url)


def get_database_status() -> dict:
    settings = get_settings()
    if not settings.is_database_configured:
        return {
            "status": "not_configured",
            "checked": False,
            "detail": "DATABASE_URL is not configured.",
        }

    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:
        return {
            "status": "unhealthy",
            "checked": True,
            "detail": f"Database query failed ({type(exc).__name__}).",
        }

    return {
        "status": "healthy",
        "checked": True,
        "detail": "SELECT 1 succeeded via SQLAlchemy.",
    }
