from sqlalchemy import select

from app.database.connection import get_session
from app.models import Profile, User, UserRole

EMAIL = "roles@example.test"


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _register_and_login(client):
    headers = _csrf(client)
    registered = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Role Tester", "email": EMAIL, "password": "Password1"},
        headers=headers,
    )
    assert registered.status_code == 201
    assert client.post(
        "/api/v1/auth/login",
        json={"email": EMAIL, "password": "Password1"},
        headers=_csrf(client),
    ).status_code == 200


def test_registration_role_is_authorization_role(client, db):
    _register_and_login(client)
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "user"

    session = get_session()
    user = session.scalar(select(User).where(User.email == EMAIL))
    assert session.scalar(select(UserRole).where(UserRole.user_id == user.id)).role == "user"
    session.close()


def test_profile_role_is_application_role(client, db):
    _register_and_login(client)
    response = client.get("/api/v1/profiles/me")
    assert response.status_code == 200
    assert response.json()["role"] == "student"

    session = get_session()
    user = session.scalar(select(User).where(User.email == EMAIL))
    assert session.get(Profile, user.id).role == "student"
    session.close()


def test_profile_update_cannot_raise_authorization_role(client, db):
    _register_and_login(client)
    response = client.patch(
        "/api/v1/profiles/me",
        json={"role": "admin", "bio": "still a student"},
        headers=_csrf(client),
    )
    assert response.status_code == 200
    assert response.json()["role"] == "student"
    assert client.get("/api/v1/auth/me").json()["user"]["role"] == "user"
