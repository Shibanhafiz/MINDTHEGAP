import uuid

from fastapi.testclient import TestClient

from app.database.connection import get_session
from app.main import create_app
from app.models import (
    AssessmentAttempt,
    GithubRepository,
    RepositoryAnalysis,
    RepositoryTechnology,
    Skill,
    SkillCategory,
    UserSkill,
)
from sqlalchemy import select


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _auth_client(email):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Tester", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def _seed_catalogue():
    session = get_session()
    categories = {}
    for name in ["Programming Languages", "Web Development", "Database Management", "Development Tools", "Data Science"]:
        row = session.scalar(select(SkillCategory).where(SkillCategory.name == name))
        if row is None:
            row = SkillCategory(name=name)
            session.add(row)
            session.flush()
        categories[name] = row.id
    for name, cat in [
        ("Python", "Programming Languages"),
        ("JavaScript", "Programming Languages"),
        ("TypeScript", "Programming Languages"),
        ("React", "Web Development"),
        ("Next.js", "Web Development"),
        ("FastAPI", "Web Development"),
        ("PostgreSQL", "Database Management"),
        ("Docker", "Development Tools"),
        ("Scikit-learn", "Data Science"),
    ]:
        normalized = name.lower()
        if not session.scalar(select(Skill).where(Skill.normalized_name == normalized)):
            session.add(Skill(name=name, normalized_name=normalized, category=cat, category_id=categories[cat]))
    session.commit()
    session.close()


def _add_user_skill(email, skill_name, proficiency="beginner", source="self_learning"):
    session = get_session()
    from app.models import User
    user = session.scalar(select(User).where(User.email == email))
    skill = session.scalar(select(Skill).where(Skill.name == skill_name))
    session.add(UserSkill(user_id=user.id, skill_id=skill.id, proficiency_level=proficiency, acquisition_source=source))
    session.commit()
    session.close()


def _add_assessment(email, skill_name, score=100.0):
    session = get_session()
    from datetime import datetime, timezone
    from app.models import User
    user = session.scalar(select(User).where(User.email == email))
    skill = session.scalar(select(Skill).where(Skill.name == skill_name))
    session.add(AssessmentAttempt(user_id=user.id, skill_id=skill.id, difficulty="beginner", total_questions=3, correct_answers=3 if score==100 else 2, score_percentage=score, status="submitted", submitted_at=datetime.now(timezone.utc), time_taken_seconds=30))
    session.commit()
    session.close()


def _add_github_evidence(email, skill_name):
    session = get_session()
    from app.models import User
    user = session.scalar(select(User).where(User.email == email))
    skill = session.scalar(select(Skill).where(Skill.name == skill_name))
    repo = GithubRepository(user_id=user.id, github_owner='octo', repository_name='demo', repository_url='https://github.com/octo/demo', github_repository_id=1, default_branch='main', visibility='public')
    session.add(repo)
    session.flush()
    analysis = RepositoryAnalysis(repository_id=repo.id, status='completed')
    session.add(analysis)
    session.flush()
    session.add(RepositoryTechnology(analysis_id=analysis.id, skill_id=skill.id, technology_name=skill_name, detection_source='dependency', evidence_description='found', confidence_level='strong'))
    session.commit()
    session.close()


def test_gap_analysis_create_list_get_delete_and_ownership(db):
    _seed_catalogue()
    owner = _auth_client("gap-owner@example.test")
    other = _auth_client("gap-other@example.test")
    _add_user_skill("gap-owner@example.test", "Python", proficiency="intermediate")
    _add_assessment("gap-owner@example.test", "Python", score=100.0)
    _add_github_evidence("gap-owner@example.test", "React")

    jd = """
    Junior Developer
    Requirements:
    - Python
    - FastAPI
    - PostgreSQL
    Nice to have:
    - React
    - Docker
    """
    created = owner.post("/api/v1/gap-analysis/analyze", json={"title": "Junior Dev", "company": "Acme", "raw_text": jd}, headers=_csrf(owner))
    assert created.status_code == 201
    data = created.json()
    names = {r["skill_name"] for r in data["skill_results"]}
    assert {"Python", "FastAPI", "PostgreSQL", "React", "Docker"}.issubset(names)
    by_name = {r["skill_name"]: r for r in data["skill_results"]}
    assert by_name["Python"]["status"] == "matched"
    assert by_name["FastAPI"]["status"] == "missing"
    assert by_name["React"]["requirement_type"] == "preferred"
    assert by_name["React"]["status"] in {"partial", "matched"}
    assert "limitations" in data
    assert data["raw_text"].strip().startswith("Junior Developer")

    listing = owner.get("/api/v1/gap-analysis")
    assert listing.status_code == 200
    assert len(listing.json()) == 1
    assert listing.json()[0]["missing_skill_count"] >= 1

    detail = owner.get(f"/api/v1/gap-analysis/{data['id']}")
    assert detail.status_code == 200

    # ownership
    assert other.get(f"/api/v1/gap-analysis/{data['id']}").status_code == 404
    assert other.delete(f"/api/v1/gap-analysis/{data['id']}", headers=_csrf(other)).status_code == 404

    deleted = owner.delete(f"/api/v1/gap-analysis/{data['id']}", headers=_csrf(owner))
    assert deleted.status_code == 204
    assert owner.get("/api/v1/gap-analysis").json() == []


def test_gap_analysis_validation_auth_csrf(db):
    _seed_catalogue()
    anon = TestClient(create_app())
    assert anon.get("/api/v1/gap-analysis").status_code == 401
    client = _auth_client("gap-val@example.test")
    # missing csrf
    assert client.post("/api/v1/gap-analysis/analyze", json={"raw_text": "Python developer needed"}).status_code == 403
    # too short (schema validation)
    bad = client.post("/api/v1/gap-analysis/analyze", json={"raw_text": "short"}, headers=_csrf(client))
    assert bad.status_code == 422
