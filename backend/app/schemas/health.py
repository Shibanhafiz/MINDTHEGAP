from pydantic import BaseModel


class DatabaseHealth(BaseModel):
    status: str
    checked: bool
    detail: str | None = None


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    database: DatabaseHealth


class ErrorResponse(BaseModel):
    detail: str
