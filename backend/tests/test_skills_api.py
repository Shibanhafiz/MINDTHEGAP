import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database.connection import get_session
from app.main import create_app
from app.models import Skill, SkillCategory, UserSkill

CATEGORIES = ["Programming Languages", "Web Development", "Database Management"]


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _seed(db):
    session = get_session()
    for name in CATEGORIES:
        if not session.scalar(select(SkillCategory).where(SkillCategory.name == name)):
            session.add(SkillCategory(name=name))
    session.commit()
    entries = [
        ("Python", "Programming Languages"),
        ("Java", "Programming Languages"),
        ("React", "Web Development"),
        ("PostgreSQL", "Database Management"),
    ]
    for name, category in entries:
        normalized = name.lower()
        if session.scalar(select(Skill).where(Skill.normalized_name == normalized)):
            continue
        category_row = session.scalar(
            select(SkillCategory).where(SkillCategory.name == category)
        )
        session.add(
            Skill(
                name=name,
                normalized_name=normalized,
                category=category,
                category_id=category_row.id,
            )
        )
    session.commit()
    return {
        row.name: str(row.id)
        for row in session.scalars(select(Skill)).all()
    }


def _auth_client(email):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Skills Tester", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def _add(client, skill_id, **overrides):
    payload = {
        "skill_id": skill_id,
        "proficiency_level": "beginner",
        "acquisition_source": "self_learning",
        "years_of_experience": 1,
        "evidence_url": "https://example.com/profile",
        "notes": "Learning note",
    }
    payload.update(overrides)
    return client.post("/api/v1/skills", json=payload, headers=_csrf(client))


def test_catalogue_requires_no_authentication(db):
    _seed(db)
    response = TestClient(create_app()).get("/api/v1/skills/catalogue")
    assert response.status_code == 200
    data = response.json()
    assert len(data["categories"]) >= 3
    assert any(skill["name"] == "Python" for skill in data["skills"])


def test_add_valid_skill_persists(db):
    ids = _seed(db)
    client = _auth_client("add@example.test")
    response = _add(client, ids["Python"], proficiency_level="intermediate")
    assert response.status_code == 201
    data = response.json()
    assert data["skill_name"] == "Python"
    assert data["proficiency_level"] == "intermediate"
    assert data["acquisition_source"] == "self_learning"

    session = get_session()
    stored = session.scalar(select(UserSkill).where(UserSkill.id == uuid.UUID(data["id"])))
    assert stored is not None and stored.notes == "Learning note"
    session.close()


def test_duplicate_skill_rejected(db):
    ids = _seed(db)
    client = _auth_client("duplicate@example.test")
    assert _add(client, ids["Python"]).status_code == 201
    response = _add(client, ids["Python"])
    assert response.status_code == 409


def test_invalid_skill_and_inputs_rejected(db):
    ids = _seed(db)
    client = _auth_client("invalid@example.test")
    assert _add(client, str(uuid.uuid4())).status_code == 404
    assert _add(client, ids["Python"], proficiency_level="expert").status_code == 422
    assert _add(client, ids["Python"], acquisition_source="hack").status_code == 422
    assert _add(client, ids["Python"], years_of_experience=-1).status_code == 422
    assert _add(client, ids["Python"], evidence_url="javascript:alert(1)").status_code == 422
    assert _add(client, ids["Python"]).status_code == 201


def test_list_search_and_filters(db):
    ids = _seed(db)
    client = _auth_client("filters@example.test")
    _add(client, ids["Python"], proficiency_level="beginner")
    _add(client, ids["Java"], proficiency_level="advanced")
    _add(client, ids["React"], proficiency_level="advanced")

    all_skills = client.get("/api/v1/skills").json()
    assert {item["skill_name"] for item in all_skills} == {"Python", "Java", "React"}

    searched = client.get("/api/v1/skills", params={"search": "java"}).json()
    assert [item["skill_name"] for item in searched] == ["Java"]

    by_category = client.get(
        "/api/v1/skills", params={"category": "Programming Languages"}
    ).json()
    assert {item["skill_name"] for item in by_category} == {"Python", "Java"}

    advanced = client.get(
        "/api/v1/skills", params={"proficiency": "advanced"}
    ).json()
    assert {item["skill_name"] for item in advanced} == {"Java", "React"}


def test_get_update_partial_and_delete(db):
    ids = _seed(db)
    client = _auth_client("crud@example.test")
    created = _add(client, ids["Python"]).json()
    skill_id = created["id"]

    response = client.get(f"/api/v1/skills/{skill_id}")
    assert response.status_code == 200
    assert response.json()["skill_name"] == "Python"

    patched = client.patch(
        f"/api/v1/skills/{skill_id}",
        json={"proficiency_level": "advanced"},
        headers=_csrf(client),
    )
    assert patched.status_code == 200
    assert patched.json()["acquisition_source"] == "self_learning"
    assert patched.json()["notes"] == "Learning note"
    assert patched.json()["proficiency_level"] == "advanced"

    assert client.delete(f"/api/v1/skills/{skill_id}", headers=_csrf(client)).status_code == 204
    assert client.get(f"/api/v1/skills/{skill_id}").status_code == 404


def test_invalid_update_and_nonexistent_skill(db):
    _seed(db)
    client = _auth_client("update@example.test")
    assert client.patch(
        f"/api/v1/skills/{uuid.uuid4()}",
        json={"proficiency_level": "advanced"},
        headers=_csrf(client),
    ).status_code == 404
    created = _add(client, _seed(db)["Python"]).json()
    assert client.patch(
        f"/api/v1/skills/{created['id']}",
        json={"acquisition_source": "invalid"},
        headers=_csrf(client),
    ).status_code == 422


def test_cross_user_access_denied(db):
    ids = _seed(db)
    owner = _auth_client("owner@example.test")
    other = _auth_client("other@example.test")
    record_id = _add(owner, ids["Python"]).json()["id"]

    assert other.get(f"/api/v1/skills/{record_id}").status_code == 404
    assert other.patch(
        f"/api/v1/skills/{record_id}",
        json={"proficiency_level": "advanced"},
        headers=_csrf(other),
    ).status_code == 404
    assert other.delete(f"/api/v1/skills/{record_id}", headers=_csrf(other)).status_code == 404
    assert other.get("/api/v1/skills").json() == []


def test_summary_uses_real_records(db):
    ids = _seed(db)
    client = _auth_client("summary@example.test")
    assert client.get("/api/v1/skills/summary").json()["total"] == 0

    _add(client, ids["Python"], proficiency_level="beginner")
    _add(client, ids["Java"], proficiency_level="advanced")
    _add(client, ids["PostgreSQL"], proficiency_level="advanced")

    summary = client.get("/api/v1/skills/summary").json()
    assert summary == {
        "total": 3,
        "beginner": 1,
        "intermediate": 0,
        "advanced": 2,
        "by_category": {
            "Programming Languages": 2,
            "Database Management": 1,
        },
    }


def test_unauthenticated_requests_rejected(db):
    _seed(db)
    client = TestClient(create_app())
    assert client.get("/api/v1/skills").status_code == 401
    assert client.get("/api/v1/skills/summary").status_code == 401
    assert client.post(
        "/api/v1/skills", json={"skill_id": str(uuid.uuid4())}, headers=_csrf(client)
    ).status_code == 401
    assert client.get(f"/api/v1/skills/{uuid.uuid4()}").status_code == 401


def test_mutations_require_csrf(db):
    ids = _seed(db)
    client = _auth_client("csrf@example.test")
    assert client.post(
        "/api/v1/skills",
        json={
            "skill_id": ids["Python"],
            "proficiency_level": "beginner",
            "acquisition_source": "project",
        },
    ).status_code == 403
