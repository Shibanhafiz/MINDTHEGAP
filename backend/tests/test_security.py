import time

import jwt
import pytest
from fastapi import HTTPException

from app.core.security import (
    TokenExpiredError,
    TokenVerificationError,
    extract_user_id,
    verify_supabase_token,
)
from app.services.auth import get_current_user_id

TEST_SECRET = "test-jwt-secret"
TEST_USER_ID = "11111111-1111-1111-1111-111111111111"
TEST_ISSUER = "http://localhost:1/auth/v1"
TEST_AUDIENCE = "authenticated"
APP_ISSUER = "mind-the-gap-ai"
APP_AUDIENCE = "mind-the-gap-ai-api"


def _make_token(payload_overrides=None, secret=TEST_SECRET):
    payload = {
        "sub": TEST_USER_ID,
        "aud": TEST_AUDIENCE,
        "iss": TEST_ISSUER,
        "exp": int(time.time()) + 600,
        "role": "authenticated",
    }
    if payload_overrides:
        payload.update(payload_overrides)
    return jwt.encode(payload, secret, algorithm="HS256")


def _make_app_token(payload_overrides=None):
    payload = {
        "sub": TEST_USER_ID,
        "iss": APP_ISSUER,
        "aud": APP_AUDIENCE,
        "type": "access",
        "exp": int(time.time()) + 600,
        "iat": int(time.time()),
    }
    if payload_overrides:
        payload.update(payload_overrides)
    return jwt.encode(payload, TEST_SECRET, algorithm="HS256")


def test_verify_accepts_valid_token():
    payload = verify_supabase_token(
        _make_token(),
        jwt_secret=TEST_SECRET,
        issuer=TEST_ISSUER,
        audience=TEST_AUDIENCE,
    )
    assert payload["sub"] == TEST_USER_ID


def test_verify_rejects_wrong_secret():
    with pytest.raises(TokenVerificationError):
        verify_supabase_token(
            _make_token(),
            jwt_secret="wrong-secret",
            issuer=TEST_ISSUER,
            audience=TEST_AUDIENCE,
        )


def test_verify_rejects_expired_token():
    token = _make_token(payload_overrides={"exp": int(time.time()) - 10})
    with pytest.raises(TokenExpiredError):
        verify_supabase_token(
            token,
            jwt_secret=TEST_SECRET,
            issuer=TEST_ISSUER,
            audience=TEST_AUDIENCE,
        )


def test_verify_rejects_garbage_token():
    with pytest.raises(TokenVerificationError):
        verify_supabase_token(
            "not.a.jwt",
            jwt_secret=TEST_SECRET,
            issuer=TEST_ISSUER,
            audience=TEST_AUDIENCE,
        )


def test_verify_rejects_wrong_audience():
    token = _make_token(payload_overrides={"aud": "service_role"})
    with pytest.raises(TokenVerificationError):
        verify_supabase_token(
            token,
            jwt_secret=TEST_SECRET,
            issuer=TEST_ISSUER,
            audience=TEST_AUDIENCE,
        )


def test_verify_rejects_token_without_sub():
    token = _make_token(payload_overrides={"sub": None})
    with pytest.raises(TokenVerificationError):
        verify_supabase_token(
            token,
            jwt_secret=TEST_SECRET,
            issuer=TEST_ISSUER,
            audience=TEST_AUDIENCE,
        )


def test_extract_user_id_requires_sub():
    with pytest.raises(TokenVerificationError):
        extract_user_id({})


def test_get_current_user_id_requires_authorization_header():
    with pytest.raises(HTTPException) as exc_info:
        get_current_user_id(authorization=None)
    assert exc_info.value.status_code == 401


def test_get_current_user_id_rejects_malformed_header():
    with pytest.raises(HTTPException) as exc_info:
        get_current_user_id(authorization="Basic abc123")
    assert exc_info.value.status_code == 401


def test_get_current_user_id_rejects_invalid_token():
    with pytest.raises(HTTPException) as exc_info:
        get_current_user_id(authorization="Bearer garbage.token.value")
    assert exc_info.value.status_code == 401


def test_get_current_user_id_rejects_expired_token():
    token = _make_app_token(payload_overrides={"exp": int(time.time()) - 10})
    with pytest.raises(HTTPException) as exc_info:
        get_current_user_id(authorization=f"Bearer {token}")
    assert exc_info.value.status_code == 401


def test_get_current_user_id_accepts_valid_token():
    user_id = get_current_user_id(authorization=f"Bearer {_make_app_token()}")
    assert user_id == TEST_USER_ID


def test_get_current_user_id_reports_unconfigured_jwt_secret(monkeypatch, clear_settings_cache):
    monkeypatch.setenv("JWT_SECRET", "")
    with pytest.raises(HTTPException) as exc_info:
        get_current_user_id(authorization=f"Bearer {_make_app_token()}")
    assert exc_info.value.status_code == 503
