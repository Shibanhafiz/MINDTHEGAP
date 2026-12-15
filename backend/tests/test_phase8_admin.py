import uuid

import pytest
from fastapi.testclient import TestClient

from app.database.connection import get_session
from app.main import create_app
from app.services.admin import AdminConflictError, set_user_active
from app.models import AssessmentOption, AssessmentQuestion, Skill, SkillCategory, User, UserRole
from sqlalchemy import select


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def _client():
    return TestClient(create_app())


def _register(client, email, password="Password1"):
    r = client.post("/api/v1/auth/register", json={"full_name": "Tester", "email": email, "password": password}, headers=_csrf(client))
    assert r.status_code == 201
    return r.json()


def _login(client, email, password="Password1"):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password}, headers=_csrf(client))
    assert r.status_code == 200
    return r


def _make_admin(email):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    role = session.scalar(select(UserRole).where(UserRole.user_id == user.id))
    role.role = "admin"
    session.commit()
    session.close()


def _seed_skill():
    session = get_session()
    cat = session.scalar(select(SkillCategory).where(SkillCategory.name == "Programming Languages"))
    if cat is None:
        cat = SkillCategory(name="Programming Languages")
        session.add(cat)
        session.flush()
    skill = session.scalar(select(Skill).where(Skill.normalized_name == "python"))
    if skill is None:
        skill = Skill(name="Python", normalized_name="python", category="Programming Languages", category_id=cat.id)
        session.add(skill)
        session.commit()
        session.refresh(skill)
    sid = skill.id
    session.close()
    return sid


def test_admin_endpoints_require_admin_role(db):
    user = _client()
    _register(user, "user1@example.test")
    _login(user, "user1@example.test")
    assert user.get("/api/v1/admin/stats").status_code == 403
    assert user.get("/api/v1/admin/users").status_code == 403

    admin = _client()
    _register(admin, "admin@example.test")
    _make_admin("admin@example.test")
    _login(admin, "admin@example.test")
    stats = admin.get("/api/v1/admin/stats")
    assert stats.status_code == 200
    body = stats.json()
    assert body["total_users"] >= 2
    assert "open_reports" in body


def test_admin_can_disable_and_reactivate_user(db):
    admin = _client(); _register(admin, "admin2@example.test"); _make_admin("admin2@example.test"); _login(admin, "admin2@example.test")
    target = _client(); target_user = _register(target, "target@example.test"); _login(target, "target@example.test")

    # disable
    r = admin.patch(f"/api/v1/admin/users/{target_user['id']}", json={"is_active": False}, headers=_csrf(admin))
    assert r.status_code == 200
    assert r.json()["is_active"] is False

    # disabled user cannot access protected endpoint
    me = target.get("/api/v1/auth/me")
    assert me.status_code == 403

    # disabled user cannot login
    login = target.post("/api/v1/auth/login", json={"email": "target@example.test", "password": "Password1"}, headers=_csrf(target))
    assert login.status_code == 403

    # reactivate
    r2 = admin.patch(f"/api/v1/admin/users/{target_user['id']}", json={"is_active": True}, headers=_csrf(admin))
    assert r2.status_code == 200
    assert r2.json()["is_active"] is True
    login2 = target.post("/api/v1/auth/login", json={"email": "target@example.test", "password": "Password1"}, headers=_csrf(target))
    assert login2.status_code == 200


def test_duplicate_question_returns_409_not_500(db):
    skill_id = _seed_skill()
    admin = _client()
    _register(admin, "dupq@example.test")
    _make_admin("dupq@example.test")
    _login(admin, "dupq@example.test")

    payload = {
        "skill_id": str(skill_id),
        "question_text": "Duplicate question text?",
        "difficulty": "beginner",
        "explanation": "An explanation.",
        "is_active": True,
        "options": [
            {"option_text": "Yes", "display_order": 1, "is_correct": True},
            {"option_text": "No", "display_order": 2, "is_correct": False},
        ],
    }
    first = admin.post("/api/v1/admin/assessment-questions", json=payload, headers=_csrf(admin))
    assert first.status_code == 201

    duplicate = admin.post("/api/v1/admin/assessment-questions", json=payload, headers=_csrf(admin))
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"]


def test_admin_question_crud_and_activation(db):
    skill_id = _seed_skill()
    admin = _client(); _register(admin, "adminq@example.test"); _make_admin("adminq@example.test"); _login(admin, "adminq@example.test")

    payload = {
        "skill_id": str(skill_id),
        "question_text": "What does len() return in Python?",
        "difficulty": "beginner",
        "explanation": "len() returns the number of items.",
        "is_active": True,
        "options": [
            {"option_text": "Number of items", "display_order": 1, "is_correct": True},
            {"option_text": "Last index", "display_order": 2, "is_correct": False},
            {"option_text": "Capacity", "display_order": 3, "is_correct": False},
        ],
    }
    created = admin.post("/api/v1/admin/assessment-questions", json=payload, headers=_csrf(admin))
    assert created.status_code == 201
    qid = created.json()["id"]
    assert created.json()["is_active"] is True

    listed = admin.get("/api/v1/admin/assessment-questions")
    assert listed.status_code == 200
    assert any(q["id"] == qid for q in listed.json()["items"])

    # deactivate
    updated = admin.patch(f"/api/v1/admin/assessment-questions/{qid}", json={"is_active": False}, headers=_csrf(admin))
    assert updated.status_code == 200
    assert updated.json()["is_active"] is False

    # invalid: two correct options
    bad = admin.post("/api/v1/admin/assessment-questions", json={**payload, "question_text": "Another?" , "options": [
        {"option_text": "A", "display_order": 1, "is_correct": True},
        {"option_text": "B", "display_order": 2, "is_correct": True},
    ]}, headers=_csrf(admin))
    assert bad.status_code == 409

    # non-admin cannot create
    user = _client(); _register(user, "qnope@example.test"); _login(user, "qnope@example.test")
    assert user.post("/api/v1/admin/assessment-questions", json=payload, headers=_csrf(user)).status_code == 403



def test_service_refuses_to_disable_last_active_admin(db):
    admin = _client(); _register(admin, "lastadmin@example.test"); _make_admin("lastadmin@example.test"); _login(admin, "lastadmin@example.test")
    session = get_session()
    user = session.scalar(select(User).where(User.email == "lastadmin@example.test"))
    with pytest.raises(AdminConflictError):
        set_user_active(session, user_id=user.id, is_active=False, actor_id=uuid.uuid4())
    session.close()
