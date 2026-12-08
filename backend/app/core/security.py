import base64
import hashlib
import hmac
import secrets
import time

import jwt
from jwt import ExpiredSignatureError, InvalidTokenError, PyJWTError

ACCESS_TOKEN_TYPE = "access"


class TokenVerificationError(Exception):
    pass


class TokenExpiredError(TokenVerificationError):
    pass


def create_access_token(
    user_id,
    *,
    secret: str,
    issuer: str,
    audience: str,
    ttl_minutes: int,
) -> str:
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "iss": issuer,
        "aud": audience,
        "iat": now,
        "nbf": now,
        "exp": now + ttl_minutes * 60,
        "type": ACCESS_TOKEN_TYPE,
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def decode_access_token(
    token: str,
    *,
    secret: str,
    issuer: str,
    audience: str,
) -> dict:
    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience=audience,
            issuer=issuer,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_nbf": True,
                "verify_aud": True,
                "verify_iss": True,
                "require": ["exp", "sub", "type"],
            },
        )
    except ExpiredSignatureError:
        raise TokenExpiredError("Token has expired.")
    except PyJWTError as exc:
        raise TokenVerificationError(f"Invalid token: {exc}")

    if payload.get("type") != ACCESS_TOKEN_TYPE:
        raise TokenVerificationError("Unexpected token type.")
    return payload


def generate_csrf_token(secret: str) -> str:
    nonce = secrets.token_urlsafe(24)
    signature = hmac.new(secret.encode(), nonce.encode(), hashlib.sha256).hexdigest()
    return f"{nonce}.{signature}"


def verify_csrf_token(token: str | None, secret: str) -> bool:
    if not token or "." not in token:
        return False
    nonce, signature = token.rsplit(".", 1)
    expected = hmac.new(secret.encode(), nonce.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(signature, expected)


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(32)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


# Legacy helpers retained for compatibility with earlier tests.
def verify_supabase_token(
    token: str,
    *,
    jwt_secret: str,
    issuer: str | None = None,
    audience: str = "authenticated",
) -> dict:
    options = {
        "verify_signature": True,
        "verify_exp": True,
        "verify_aud": bool(audience),
        "verify_iss": bool(issuer),
        "require": ["exp", "sub"],
    }
    try:
        payload = jwt.decode(
            token,
            jwt_secret,
            algorithms=["HS256"],
            audience=audience if audience else None,
            issuer=issuer,
            options=options,
        )
    except ExpiredSignatureError:
        raise TokenExpiredError("Token has expired.")
    except InvalidTokenError as exc:
        raise TokenVerificationError(f"Invalid token: {exc}")
    return payload


def extract_user_id(payload: dict) -> str:
    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise TokenVerificationError("Token is missing the 'sub' (user id) claim.")
    return user_id
