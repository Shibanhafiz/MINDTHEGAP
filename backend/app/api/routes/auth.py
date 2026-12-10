import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.cookies import REFRESH_COOKIE, clear_auth_cookies, set_auth_cookies
from app.api.deps import get_current_user, get_db_session, require_csrf
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import (
    TokenExpiredError,
    TokenVerificationError,
    decode_access_token,
    generate_csrf_token,
)
from app.models import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserResponse
from app.services.auth import (
    InvalidCredentialsError,
    SessionReuseError,
    authenticate_user,
    create_session,
    register_user,
    revoke_session,
    rotate_session,
)
from app.services.rate_limit import limiter

router = APIRouter(tags=["auth"])


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _user_response(user) -> UserResponse:
    role = user.role_record.role if user.role_record else "user"
    return UserResponse(
        id=str(user.id), full_name=user.full_name, email=user.email, role=role
    )


@router.get("/csrf")
def csrf_token(request: Request, response: Response):
    settings = get_settings()
    token = request.cookies.get(settings.csrf_cookie_name) or generate_csrf_token(
        settings.csrf_secret
    )
    response.set_cookie(
        settings.csrf_cookie_name,
        token,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )
    return {"csrf_token": token}


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=UserResponse,
    dependencies=[Depends(require_csrf)],
)
def register(
    payload: RegisterRequest,
    request: Request,
    session: Session = Depends(get_db_session),
):
    if not limiter.check("register", _client_ip(request), 5, 60):
        raise HTTPException(status_code=429, detail="Too many registration attempts.")
    try:
        user = register_user(session, payload)
    except AppError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return _user_response(user)


@router.post("/login", response_model=UserResponse, dependencies=[Depends(require_csrf)])
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    session: Session = Depends(get_db_session),
):
    if not limiter.check("login", _client_ip(request), 10, 60):
        raise HTTPException(status_code=429, detail="Too many login attempts.")

    try:
        user = authenticate_user(session, payload.email, payload.password)
    except InvalidCredentialsError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    settings = get_settings()
    access, refresh = create_session(session, user.id, settings)
    set_auth_cookies(response, access, refresh, settings)
    return _user_response(user)


@router.post("/refresh", response_model=UserResponse, dependencies=[Depends(require_csrf)])
def refresh(
    request: Request,
    response: Response,
    session: Session = Depends(get_db_session),
):
    if not limiter.check("refresh", _client_ip(request), 30, 60):
        raise HTTPException(status_code=429, detail="Too many refresh attempts.")

    raw = request.cookies.get(REFRESH_COOKIE)
    if not raw:
        raise HTTPException(status_code=401, detail="No refresh session.")

    settings = get_settings()
    try:
        result = rotate_session(session, raw, settings)
    except SessionReuseError as exc:
        clear_auth_cookies(response, settings)
        raise HTTPException(status_code=401, detail=str(exc))
    if result is None:
        clear_auth_cookies(response, settings)
        raise HTTPException(status_code=401, detail="Invalid refresh session.")

    access, new_refresh = result
    set_auth_cookies(response, access, new_refresh, settings)
    try:
        payload = decode_access_token(
            access,
            secret=settings.jwt_secret,
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
    except (TokenVerificationError, TokenExpiredError):
        raise HTTPException(status_code=401, detail="Invalid session.")
    try:
        user_id = uuid.UUID(str(payload.get("sub")))
    except (ValueError, TypeError):
        user_id = None
    user = session.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid session.")
    return _user_response(user)


@router.post("/logout", dependencies=[Depends(require_csrf)])
def logout(
    request: Request,
    response: Response,
    session: Session = Depends(get_db_session),
):
    settings = get_settings()
    revoke_session(session, request.cookies.get(REFRESH_COOKIE), settings)
    clear_auth_cookies(response, settings)
    return {"message": "Signed out."}


@router.get("/me", response_model=AuthResponse)
def me(
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return AuthResponse(user=_user_response(current_user))
