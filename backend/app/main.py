import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.router import api_router
from app.core.config import (
    Settings,
    get_settings,
    validate_cors_for_production,
    validate_production_security,
)
from app.core.errors import AppError, ConfigurationError
from app.core.security import generate_csrf_token
from app.database.connection import dispose_engine

logger = logging.getLogger("mindthegap")

# Reject oversized request bodies early. Content-Length is checked when present;
# framework-level body caps at a reverse proxy are still recommended in production.
MAX_REQUEST_BODY_BYTES = 1_048_576  # 1 MiB
MAX_RESUME_UPLOAD_BODY_BYTES = 6 * 1024 * 1024  # 5 MB file + multipart overhead


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    dispose_engine()


def create_app(settings: Settings | None = None) -> FastAPI:
    if settings is None:
        settings = get_settings()

    validate_cors_for_production(settings)
    validate_production_security(settings)

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Mind the Gap AI backend API. Skill assessment and career gap "
            "analysis for improving youth employability."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
    )

    @app.middleware("http")
    async def request_context_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        request.state.request_id = request_id
        started = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        response.headers["Cross-Origin-Resource-Policy"] = "same-site"
        if get_settings().cookie_secure:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        logger.info(
            "request method=%s path=%s status=%s duration_ms=%s request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
            request_id,
        )
        return response

    @app.middleware("http")
    async def request_size_middleware(request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                declared_size = int(content_length)
            except ValueError:
                declared_size = 0
            path = request.url.path
            limit = MAX_REQUEST_BODY_BYTES
            resumes_path = f"{settings.api_v1_prefix}/resumes"
            if request.method == "POST" and path.rstrip("/") == resumes_path:
                limit = MAX_RESUME_UPLOAD_BODY_BYTES
            if declared_size > limit:
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    content={"detail": "Request body too large."},
                )
        return await call_next(request)

    @app.middleware("http")
    async def csrf_cookie_middleware(request: Request, call_next):
        response = await call_next(request)
        current = get_settings()
        already_set = current.csrf_cookie_name in response.headers.get("set-cookie", "")
        if (
            current.csrf_cookie_name not in request.cookies
            and not already_set
            and current.is_csrf_configured
        ):
            response.set_cookie(
                current.csrf_cookie_name,
                generate_csrf_token(current.csrf_secret),
                httponly=False,
                secure=current.cookie_secure,
                samesite=current.cookie_samesite,
                path="/",
            )
        return response

    app.include_router(api_router, prefix=settings.api_v1_prefix)

    register_exception_handlers(app)

    return app


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        errors = [
            {"loc": list(error.get("loc", [])), "msg": error.get("msg", "Invalid value")}
            for error in exc.errors()
        ]
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": "Request validation failed", "errors": errors},
        )

    @app.exception_handler(ConfigurationError)
    async def configuration_error_handler(request: Request, exc: ConfigurationError):
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        # Log only the method, path and exception type. Never log request bodies,
        # cookies, tokens, or exception messages (which may contain user data).
        logger.error(
            "Unhandled error on %s %s (%s)",
            request.method,
            request.url.path,
            type(exc).__name__,
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error"},
        )


app = create_app()
