from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.database.connection import get_database_status
from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("", response_model=HealthResponse)
def health_check():
    settings = get_settings()
    database = get_database_status()
    response = HealthResponse(
        status="ok" if database["status"] != "unhealthy" else "error",
        version=settings.app_version,
        environment=settings.environment,
        database=database,
    )

    if database["status"] == "unhealthy":
        return JSONResponse(status_code=503, content=response.model_dump(mode="json"))

    return response
