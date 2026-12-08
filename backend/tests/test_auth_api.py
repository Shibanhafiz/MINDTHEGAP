import jwt
from sqlalchemy import select

from app.models import Profile, User, UserRole
from app.database.connection import get_session


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    assert response.status_code == 200
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _register(client, email="student@example.com", password="Password1", extra=None):
    payload = {"full_name": "Test Student", "email": email, "password": password}
    if extra:
        payload.update(extra)
    return client.post("/api/v1/auth/register", json=payload, headers=_csrf(client))


def _login(client, email="student@example.com", password="Password1"):
    return client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
        headers=_csrf(client),
    )


def test_register_creates_user_profile_and_role(client, db):
    response = _register(client, email="Student@Example.com")
    assert response.status_code == 201
    assert response.json()["role"] == "user"
    assert "password" not in response.json()

    session = get_session()
    user = session.scalar(select(User).where(User.email == "student@example.com"))
    assert user is not None
    assert user.password_hash != "Password1"
    assert user.password_hash.startswith("$argon2id$")
    assert session.get(Profile, user.id).role == "student"
    role_row = session.scalar(select(UserRole).where(UserRole.user_id == user.id))
    assert role_row is not None and role_row.role == "user"
    session.close()


def test_register_rejects_duplicate_email(client, db):
    assert _register(client).status_code == 201
    response = _register(client)
    assert response.status_code == 409


def test_register_validates_email_and_password(client, db):
    assert _register(client, email="bad-email").status_code == 422
    assert _register(client, email="a@example.com", password="short").status_code == 422


def test_login_sets_secure_cookies_without_tokens_in_json(client, db):
    _register(client)
    response = _login(client)
    assert response.status_code == 200
    assert "access_token" not in response.json()
    assert "refresh_token" not in response.json()
    assert "httponly" in response.headers.get("set-cookie", "").lower()
    assert "samesite=lax" in response.headers.get("set-cookie", "").lower()
    assert client.cookies.get("access_token")
    assert client.cookies.get("refresh_token")


def test_login_rejects_bad_credentials_generically(client, db):
    _register(client)
    unknown = _login(client, email="missing@example.com")
    wrong = _login(client, password="WrongPassword1")
    for response in (unknown, wrong):
        assert response.status_code == 401
        assert response.json()["detail"] == "Invalid email or password."


def test_me_requires_authentication(client, db):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_returns_authenticated_user(client, db):
    _register(client)
    _login(client)
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 200
    assert response.json()["user"]["email"] == "student@example.com"
    assert "password_hash" not in response.text


def test_me_rejects_invalid_and_expired_tokens(client, db):
    for overrides in ({"sub": "missing-user"}, {"exp": 1}):
        token = jwt.encode(
            {
                "sub": "11111111-1111-1111-1111-111111111111",
                "iss": "mind-the-gap-ai",
                "aud": "mind-the-gap-ai-api",
                "type": "access",
                "exp": 4102444800,
                **overrides,
            },
            "test-jwt-secret",
            algorithm="HS256",
        )
        client.cookies.set("access_token", token, path="/")
        assert client.get("/api/v1/auth/me").status_code == 401


def test_refresh_rotates_token(client, db):
    _register(client)
    _login(client)
    old = client.cookies.get("refresh_token")
    response = client.post("/api/v1/auth/refresh", headers=_csrf(client))
    assert response.status_code == 200
    assert client.cookies.get("refresh_token") != old


def test_refresh_reuse_revokes_family(client, db):
    _register(client)
    _login(client)
    csrf = client.cookies.get("mtg_csrf_token")
    original = client.cookies.get("refresh_token")
    assert client.post(
        "/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf}
    ).status_code == 200
    rotated = client.cookies.get("refresh_token")

    client.cookies.clear()
    client.cookies.set("mtg_csrf_token", csrf, path="/")
    client.cookies.set("refresh_token", original, path="/api/v1/auth")
    reuse = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert reuse.status_code == 401

    client.cookies.clear()
    client.cookies.set("mtg_csrf_token", csrf, path="/")
    client.cookies.set("refresh_token", rotated, path="/api/v1/auth")
    assert (
        client.post(
            "/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf}
        ).status_code
        == 401
    )


def test_logout_revokes_session(client, db):
    _register(client)
    _login(client)
    refresh = client.cookies.get("refresh_token")
    assert client.post("/api/v1/auth/logout", headers=_csrf(client)).status_code == 200
    client.cookies.set("refresh_token", refresh, path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh", headers=_csrf(client)).status_code == 401


def test_csrf_required_for_mutations(client, db):
    assert client.post(
        "/api/v1/auth/register",
        json={"full_name": "Test", "email": "a@example.com", "password": "Password1"},
    ).status_code == 403

    assert client.post(
        "/api/v1/auth/login",
        json={"email": "a@example.com", "password": "Password1"},
        headers={"X-CSRF-Token": "invalid.token"},
    ).status_code == 403
