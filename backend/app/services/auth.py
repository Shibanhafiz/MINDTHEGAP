import uuid
from datetime import datetime, timedelta, timezone

from fastapi import Header, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import (
    TokenExpiredError,
    TokenVerificationError,
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_refresh_token,
)
from app.models import RefreshToken, User, UserRole
from app.schemas.auth import RegisterRequest
from app.services.passwords import hash_password, verify_password


class InvalidCredentialsError(AppError):
    pass


class SessionReuseError(AppError):
    pass


def get_current_user_id(authorization: str | None = Header(default=None)) -> str:
    """Legacy Bearer-token dependency retained for compatibility."""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization header.")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=401, detail="Malformed Authorization header.")
    settings = get_settings()
    if not settings.is_jwt_configured:
        raise HTTPException(status_code=503, detail="JWT verification is not configured.")
    try:
        payload = decode_access_token(
            parts[1].strip(),
            secret=settings.jwt_secret,
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
    except (TokenVerificationError, TokenExpiredError) as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(status_code=401, detail="Token is missing the 'sub' claim.")
    return user_id


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def register_user(session: Session, payload: RegisterRequest) -> User:
    existing = session.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise AppError("An account with this email already exists.")

    user = User(
        full_name=payload.full_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
    )
    session.add(user)
    session.flush()

    from app.models import Profile

    session.add(Profile(id=user.id, role="student"))
    session.add(UserRole(user_id=user.id, role="user"))
    session.commit()
    session.refresh(user)
    return user


def authenticate_user(session: Session, email: str, password: str) -> User | None:
    user = session.scalar(select(User).where(User.email == email.strip().lower()))
    if not user or not verify_password(user.password_hash, password):
        return None
    if not user.is_active:
        raise InvalidCredentialsError("Account is disabled.")
    return user


def create_session(session: Session, user_id, settings: Settings) -> tuple[str, str]:
    refresh_raw = generate_refresh_token()
    token_hash = hash_refresh_token(refresh_raw)
    now = datetime.now(timezone.utc)
    session.add(
        RefreshToken(
            user_id=user_id,
            token_hash=token_hash,
            family_id=uuid.uuid4(),
            expires_at=now + timedelta(days=settings.refresh_token_ttl_days),
            created_at=now,
        )
    )
    session.commit()
    access = create_access_token(
        user_id,
        secret=settings.jwt_secret,
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
        ttl_minutes=settings.access_token_ttl_minutes,
    )
    return access, refresh_raw


def rotate_session(
    session: Session, refresh_raw: str, settings: Settings
) -> tuple[str, str] | None:
    token_hash = hash_refresh_token(refresh_raw)
    now = datetime.now(timezone.utc)
    new_raw = generate_refresh_token()

    record = session.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == token_hash)
        .with_for_update()
    )
    if record is None:
        return None

    if (
        record.revoked_at is not None
        or record.rotated_at is not None
        or record.reuse_detected_at is not None
        or _aware(record.expires_at) <= now
    ):
        session.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == record.family_id)
            .values(revoked_at=now, reuse_detected_at=now)
        )
        session.commit()
        raise SessionReuseError("Refresh token reuse detected; session revoked.")

    user_id = record.user_id
    user = session.get(User, user_id)
    if user is None or not user.is_active:
        session.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == record.family_id)
            .values(revoked_at=now)
        )
        session.commit()
        return None

    record.rotated_at = now
    record.revoked_at = now
    session.add(
        RefreshToken(
            user_id=user_id,
            token_hash=hash_refresh_token(new_raw),
            family_id=record.family_id,
            expires_at=now + timedelta(days=settings.refresh_token_ttl_days),
            created_at=now,
        )
    )
    session.commit()

    access = create_access_token(
        user_id,
        secret=settings.jwt_secret,
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
        ttl_minutes=settings.access_token_ttl_minutes,
    )
    return access, new_raw


def revoke_session(session: Session, refresh_raw: str | None, settings: Settings) -> None:
    if not refresh_raw:
        return
    token_hash = hash_refresh_token(refresh_raw)
    now = datetime.now(timezone.utc)
    with session.begin():
        record = session.scalar(
            select(RefreshToken)
            .where(RefreshToken.token_hash == token_hash)
            .with_for_update()
        )
        if record:
            session.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == record.family_id)
                .values(revoked_at=now)
            )
