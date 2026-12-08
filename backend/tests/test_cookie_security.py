import pytest
from fastapi import Response

from app.api.cookies import set_auth_cookies
from app.core.config import Settings, validate_production_security
from app.core.errors import ConfigurationError


def test_auth_cookies_are_httponly_and_secure_when_configured():
    response = Response()
    settings = Settings(cookie_secure=True, cookie_samesite="lax")
    set_auth_cookies(response, "access", "refresh", settings)

    cookies = response.headers.getlist("set-cookie")
    assert len(cookies) == 2
    for cookie in cookies:
        lowered = cookie.lower()
        assert "httponly" in lowered
        assert "secure" in lowered
        assert "samesite=lax" in lowered
        assert "password" not in lowered


def test_production_requires_secure_cookies_and_secrets():
    settings = Settings(
        environment="production",
        cookie_secure=False,
        jwt_secret="secret",
        csrf_secret="secret",
    )
    with pytest.raises(ConfigurationError, match="COOKIE_SECURE"):
        validate_production_security(settings)
