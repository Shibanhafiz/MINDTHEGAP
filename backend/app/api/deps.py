import uuid

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import (
    TokenExpiredError,
    TokenVerificationError,
    decode_access_token,
    verify_csrf_token,
)
from app.database.connection import get_session
from app.models import User


def get_db_session():
    session = get_session()
    try:
        yield session
    finally:
        session.close()


def get_current_user(
    request: Request,
    session: Session = Depends(get_db_session),
    authorization: str | None = Header(default=None),
) -> User:
    settings: Settings = get_settings()
    token = request.cookies.get("access_token")
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    if not settings.is_jwt_configured:
        raise HTTPException(status_code=503, detail="JWT verification is not configured.")

    try:
        payload = decode_access_token(
            token,
            secret=settings.jwt_secret,
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
    except (TokenExpiredError, TokenVerificationError) as exc:
        raise HTTPException(status_code=401, detail=str(exc))

    user_id = payload.get("sub")
    try:
        parsed_id = uuid.UUID(str(user_id)) if user_id else None
    except (ValueError, TypeError, AttributeError):
        parsed_id = None
    user = session.get(User, parsed_id) if parsed_id else None
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled.")
    return user


def require_csrf(
    request: Request,
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
) -> None:
    settings: Settings = get_settings()
    if not settings.is_csrf_configured:
        raise HTTPException(status_code=503, detail="CSRF verification is not configured.")

    cookie = request.cookies.get(settings.csrf_cookie_name)
    if (
        not x_csrf_token
        or not cookie
        or x_csrf_token != cookie
        or not verify_csrf_token(cookie, settings.csrf_secret)
    ):
        raise HTTPException(status_code=403, detail="CSRF token missing or invalid.")

def require_admin(current_user: User = Depends(get_current_user)) -> User:
    role = current_user.role_record.role if current_user.role_record else "user"
    if role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    return current_user
