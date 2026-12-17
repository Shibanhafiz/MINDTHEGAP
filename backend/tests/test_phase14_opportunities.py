import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database.connection import get_session
from app.main import create_app
from app.models import (
    AssessmentAttempt,
    GithubRepository,
    RepositoryAnalysis,
    RepositoryTechnology,
    Skill,
    SkillCategory,
    User,
    UserRole,
    UserSkill,
)


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def _client():
    return TestClient(create_app())


def _register(client, email, password="Password1"):
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Tester", "email": email, "password": password},
        headers=_csrf(client),
    )
    assert response.status_code == 201, response.text


def _login(client, email, password="Password1"):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
        headers=_csrf(client),
    )
    assert response.status_code == 200, response.text


def _make_admin(email):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    role = session.scalar(select(UserRole).where(UserRole.user_id == user.id))
    role.role = "admin"
    session.commit()
    session.close()


def _seed_catalogue(db):
    session = get_session()
    category = SkillCategory(name="Programming Languages")
    web = SkillCategory(name="Web Development")
    session.add_all([category, web])
    session.flush()
    ids = {}
    for name, cat in [
        ("Python", category),
        ("PostgreSQL", category),
        ("FastAPI", web),
        ("Docker", web),
        ("React", web),
    ]:
        skill = Skill(
            name=name,
            normalized_name=name.lower(),
            category=cat.name,
            category_id=cat.id,
        )
        session.add(skill)
        session.flush()
        ids[name] = str(skill.id)
    session.commit()
    session.close()
    return ids


def _declare(client, skill_id, proficiency="beginner"):
    response = client.post(
        "/api/v1/skills",
        json={
            "skill_id": skill_id,
            "proficiency_level": proficiency,
            "acquisition_source": "self_learning",
        },
        headers=_csrf(client),
    )
    assert response.status_code == 201, response.text
    return response.json()


def _add_passed_attempt(email, skill_name, score=100.0):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    skill = session.scalar(select(Skill).where(Skill.name == skill_name))
    session.add(
        AssessmentAttempt(
            user_id=user.id,
            skill_id=skill.id,
            difficulty="beginner",
            total_questions=3,
            correct_answers=3 if score >= 100 else 2,
            score_percentage=score,
            status="submitted",
            started_at=datetime.now(timezone.utc),
            submitted_at=datetime.now(timezone.utc),
            time_taken_seconds=30,
        )
    )
    session.commit()
    session.close()


def _add_github_evidence(email, skill_name):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    skill = session.scalar(select(Skill).where(Skill.name == skill_name))
    repo = GithubRepository(
        user_id=user.id,
        github_owner="octo",
        repository_name="profile-demo",
        repository_url="https://github.com/octo/profile-demo",
        github_repository_id=1,
        default_branch="main",
        visibility="public",
    )
    session.add(repo)
    session.flush()
    analysis = RepositoryAnalysis(repository_id=repo.id, status="completed")
    session.add(analysis)
    session.flush()
    session.add(
        RepositoryTechnology(
            analysis_id=analysis.id,
            skill_id=skill.id,
            technology_name=skill_name,
            detection_source="dependency",
            evidence_description="found in requirements",
            confidence_level="strong",
        )
    )
    session.commit()
    session.close()


def _opp_payload(**overrides):
    payload = {
        "title": "Backend Hackathon 2026",
        "company": "Example Student Association",
        "description": "Demo listing for tests. Not a real opening.",
        "opportunity_type": "hackathon",
        "experience_level": "entry",
        "work_mode": "remote",
        "eligibility": "Students and early-career learners",
        "location": "Online",
        "skills_required": ["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
        "preferred_skills": ["Docker", "React"],
        "application_url": "https://example.com/apply",
        "application_deadline": None,
        "is_published": True,
        "is_active": True,
    }
    payload.update(overrides)
    return payload


def _setup_admin_and_user(db):
    ids = _seed_catalogue(db)
    admin = _client()
    _register(admin, "p14-admin@example.test")
    _make_admin("p14-admin@example.test")
    _login(admin, "p14-admin@example.test")
    user = _client()
    _register(user, "p14-user@example.test")
    _login(user, "p14-user@example.test")
    return ids, admin, user


def test_opportunity_relevance_distinguishes_evidence_kinds(db):
    ids, admin, user = _setup_admin_and_user(db)
    # Python: passed assessment (verified), FastAPI: declared, PostgreSQL: none,
    # Kubernetes: not in catalogue. React: GitHub only, Docker: declared.
    _add_passed_attempt("p14-user@example.test", "Python", 66.67)
    _declare(user, ids["FastAPI"])
    _declare(user, ids["Docker"])
    _add_github_evidence("p14-user@example.test", "React")

    created = admin.post(
        "/api/v1/opportunities", json=_opp_payload(), headers=_csrf(admin)
    )
    assert created.status_code == 201, created.text
    created_body = created.json()
    assert created_body["opportunity_type"] == "hackathon"
    assert created_body["work_mode"] == "remote"
    assert created_body["eligibility"] == "Students and early-career learners"
    assert created_body["relevance"] is None
    oid = created_body["id"]

    listing = user.get("/api/v1/opportunities").json()
    item = next(o for o in listing["items"] if o["id"] == oid)
    rel = item["relevance"]
    assert rel["match_score"] == 50
    assert rel["level"] == "moderate"
    assert rel["matched_required"] == [
        {"skill_name": "Python", "evidence": ["assessment_verified"]},
        {"skill_name": "FastAPI", "evidence": ["declared"]},
    ]
    assert rel["missing_required"] == ["PostgreSQL", "Kubernetes"]
    assert rel["matched_preferred"] == [
        {"skill_name": "Docker", "evidence": ["declared"]},
        {"skill_name": "React", "evidence": ["github_detected"]},
    ]
    assert rel["missing_preferred"] == []
    assert rel["summary"] == (
        "Matches 2 of 4 required skills (1 assessment-verified, "
        "1 self-declared only, 0 GitHub-detected only)."
    )

    detail = user.get(f"/api/v1/opportunities/{oid}").json()
    assert detail["relevance"] == rel

    # Admin endpoints do not compute learner relevance.
    admin_detail = admin.get(f"/api/v1/opportunities/admin/{oid}").json()
    assert admin_detail["relevance"] is None

    # Another user has no evidence: no fabricated matches.
    other = _client()
    _register(other, "p14-other@example.test")
    _login(other, "p14-other@example.test")
    other_rel = other.get(f"/api/v1/opportunities/{oid}").json()["relevance"]
    assert other_rel["match_score"] == 0
    assert other_rel["level"] == "limited"
    assert other_rel["matched_required"] == []
    assert other_rel["missing_required"] == ["Python", "FastAPI", "PostgreSQL", "Kubernetes"]
    assert other_rel["summary"] == (
        "No required-skill evidence on your profile yet (0 of 4 matched)."
    )


def test_opportunity_filters_sort_and_new_categories(db):
    ids, admin, user = _setup_admin_and_user(db)
    _add_passed_attempt("p14-user@example.test", "Python", 100.0)

    strong = admin.post(
        "/api/v1/opportunities",
        json=_opp_payload(
            title="Python Training Program",
            opportunity_type="training",
            work_mode="hybrid",
            skills_required=["Python"],
            preferred_skills=[],
        ),
        headers=_csrf(admin),
    )
    assert strong.status_code == 201
    strong_id = strong.json()["id"]
    weak = admin.post(
        "/api/v1/opportunities",
        json=_opp_payload(
            title="Student Competition",
            opportunity_type="competition",
            work_mode="onsite",
            skills_required=["FastAPI", "PostgreSQL"],
            preferred_skills=["React"],
        ),
        headers=_csrf(admin),
    )
    assert weak.status_code == 201
    weak_id = weak.json()["id"]

    by_type = user.get("/api/v1/opportunities?opportunity_type=training").json()
    assert [o["id"] for o in by_type["items"]] == [strong_id]
    by_mode = user.get("/api/v1/opportunities?work_mode=onsite").json()
    assert [o["id"] for o in by_mode["items"]] == [weak_id]
    assert user.get("/api/v1/opportunities?work_mode=hybrid").json()["total"] == 1
    # Search includes eligibility text.
    searched = user.get("/api/v1/opportunities?q=early-career").json()
    assert searched["total"] == 2

    # Relevance sorting puts the stronger match first.
    ranked = user.get("/api/v1/opportunities?sort=relevance").json()
    assert [o["id"] for o in ranked["items"]][0] == strong_id
    assert ranked["items"][0]["relevance"]["level"] == "strong"
    assert ranked["items"][0]["relevance"]["match_score"] == 100
    assert ranked["items"][1]["relevance"]["match_score"] == 0

    # Preferred-only / no required skills must stay unscored.
    preferred_only = admin.post(
        "/api/v1/opportunities",
        json=_opp_payload(
            title="Student Program",
            opportunity_type="student_program",
            skills_required=[],
            preferred_skills=["Python"],
        ),
        headers=_csrf(admin),
    )
    assert preferred_only.status_code == 201
    rel = preferred_only.json()
    assert rel["opportunity_type"] == "student_program"
    detail = user.get(f"/api/v1/opportunities/{rel['id']}").json()["relevance"]
    assert detail["level"] == "unscored"
    assert detail["match_score"] is None
    assert detail["matched_preferred"] == [
        {"skill_name": "Python", "evidence": ["assessment_verified"]}
    ]

    # Invalid filters and payload values are rejected.
    assert user.get("/api/v1/opportunities?work_mode=teleport").status_code == 422
    assert user.get("/api/v1/opportunities?opportunity_type=volunteer").status_code == 422
    bad = admin.post(
        "/api/v1/opportunities",
        json=_opp_payload(work_mode="teleport"),
        headers=_csrf(admin),
    )
    assert bad.status_code == 422
    bad2 = admin.post(
        "/api/v1/opportunities",
        json=_opp_payload(opportunity_type="volunteer"),
        headers=_csrf(admin),
    )
    assert bad2.status_code == 422
    # Updating new fields works and keeps data intact.
    updated = admin.patch(
        f"/api/v1/opportunities/{weak_id}",
        json={"work_mode": "remote", "eligibility": "Open to all students"},
        headers=_csrf(admin),
    )
    assert updated.status_code == 200
    assert updated.json()["work_mode"] == "remote"
    assert updated.json()["eligibility"] == "Open to all students"
    # Non-admins still cannot create listings.
    denied = user.post("/api/v1/opportunities", json=_opp_payload(), headers=_csrf(user))
    assert denied.status_code == 403
