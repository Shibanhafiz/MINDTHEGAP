from fastapi import Response

from app.core.config import Settings

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
REFRESH_PATH = "/api/v1/auth"


def set_auth_cookies(
    response: Response, access: str, refresh: str, settings: Settings
) -> None:
    response.set_cookie(
        ACCESS_COOKIE,
        access,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=settings.access_token_ttl_minutes * 60,
        path="/",
    )
    response.set_cookie(
        REFRESH_COOKIE,
        refresh,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=settings.refresh_token_ttl_days * 86400,
        path=REFRESH_PATH,
    )


def clear_auth_cookies(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        ACCESS_COOKIE, httponly=True, secure=settings.cookie_secure,
        samesite=settings.cookie_samesite, path="/"
    )
    response.delete_cookie(
        REFRESH_COOKIE, httponly=True, secure=settings.cookie_secure,
        samesite=settings.cookie_samesite, path=REFRESH_PATH
    )
