from fastapi.testclient import TestClient

from app.main import create_app


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _signup_and_login(email):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Test User", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def test_profile_requires_authentication(client, db):
    assert client.get("/api/v1/profiles/me").status_code == 401
    assert client.patch(
        "/api/v1/profiles/me", json={"bio": "x"}, headers=_csrf(client)
    ).status_code == 401


def test_get_own_profile(client, db):
    authed = _signup_and_login("owner@example.com")
    response = authed.get("/api/v1/profiles/me")
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "owner@example.com"
    assert data["role"] == "student"
    assert data["institution"] is None


def test_partial_update_preserves_other_fields(client, db):
    authed = _signup_and_login("student@example.com")
    first = authed.patch(
        "/api/v1/profiles/me",
        json={"institution": "VTU", "graduation_year": 2027},
        headers=_csrf(authed),
    )
    assert first.status_code == 200

    second = authed.patch(
        "/api/v1/profiles/me",
        json={"bio": "Building skills."},
        headers=_csrf(authed),
    )
    assert second.status_code == 200
    assert second.json()["institution"] == "VTU"
    assert second.json()["graduation_year"] == 2027
    assert second.json()["bio"] == "Building skills."


def test_profile_update_validates_input(client, db):
    authed = _signup_and_login("student@example.com")
    response = authed.patch(
        "/api/v1/profiles/me",
        json={"graduation_year": 1800},
        headers=_csrf(authed),
    )
    assert response.status_code == 422


def test_profile_update_cannot_change_role_or_identity(client, db):
    authed = _signup_and_login("student@example.com")
    response = authed.patch(
        "/api/v1/profiles/me",
        json={
            "role": "admin",
            "email": "admin@example.com",
            "full_name": "Hacked",
            "bio": "Safe field",
        },
        headers=_csrf(authed),
    )
    assert response.status_code == 200
    assert response.json()["role"] == "student"
    assert response.json()["email"] == "student@example.com"
    assert response.json()["full_name"] == "Test User"


def test_users_cannot_access_or_modify_another_profile(client, db):
    owner = _signup_and_login("owner@example.com")
    other = _signup_and_login("other@example.com")

    owner.patch(
        "/api/v1/profiles/me", json={"bio": "Owner private note"}, headers=_csrf(owner)
    )
    other_data = other.get("/api/v1/profiles/me").json()
    assert other_data["email"] == "other@example.com"
    assert other_data["bio"] is None


def test_profile_patch_requires_csrf(client, db):
    authed = _signup_and_login("student@example.com")
    response = authed.patch("/api/v1/profiles/me", json={"bio": "x"})
    assert response.status_code == 403
