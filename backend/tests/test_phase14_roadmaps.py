import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database.connection import get_session
from app.main import create_app
from app.models import (
    AssessmentAttempt,
    AssessmentOption,
    GithubRepository,
    RepositoryAnalysis,
    RepositoryTechnology,
    Skill,
    SkillCategory,
    User,
    UserSkill,
)
from app.services.assessment_seed import seed_assessment_bank


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def _seed_catalogue(db):
    session = get_session()
    category = SkillCategory(name="Programming Languages")
    web = SkillCategory(name="Web Development")
    tools = SkillCategory(name="Development Tools")
    session.add_all([category, web, tools])
    session.flush()
    entries = [
        ("Python", category),
        ("PostgreSQL", category),
        ("TypeScript", category),
        ("FastAPI", web),
        ("React", web),
        ("Docker", tools),
    ]
    ids = {}
    for name, cat in entries:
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
    seed_assessment_bank(session)
    session.close()
    return ids


def _auth_client(email):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Roadmap Tester", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def _user_id(email):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    session.close()
    return user.id


def _skill_row(name):
    session = get_session()
    skill = session.scalar(select(Skill).where(Skill.name == name))
    session.close()
    return skill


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
    assert response.status_code == 201
    return response.json()


def _add_assessment(email, skill_name, score=100.0):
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
        repository_name=f"demo-{uuid.uuid4().hex[:6]}",
        repository_url="https://github.com/octo/demo",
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
            evidence_description="found",
            confidence_level="strong",
        )
    )
    session.commit()
    session.close()


def _analyze(client, title, jd):
    response = client.post(
        "/api/v1/gap-analysis/analyze",
        json={"title": title, "company": "Acme", "raw_text": jd},
        headers=_csrf(client),
    )
    assert response.status_code == 201, response.text
    return response.json()


def _take_assessment(client, skill_id, difficulty, correct_count):
    started = client.post(
        f"/api/v1/assessments/{skill_id}/start",
        json={"difficulty": difficulty},
        headers=_csrf(client),
    )
    assert started.status_code == 201, started.text
    attempt = started.json()
    session = get_session()
    try:
        for index, question in enumerate(attempt["questions"]):
            option = session.scalars(
                select(AssessmentOption)
                .where(
                    AssessmentOption.question_id == uuid.UUID(question["id"]),
                    AssessmentOption.is_correct.is_(index < correct_count),
                )
                .order_by(AssessmentOption.display_order)
            ).first()
            saved = client.post(
                f"/api/v1/assessments/attempts/{attempt['id']}/answers",
                json={
                    "question_id": question["id"],
                    "selected_option_id": str(option.id),
                },
                headers=_csrf(client),
            )
            assert saved.status_code == 200
    finally:
        session.close()
    submitted = client.post(
        f"/api/v1/assessments/attempts/{attempt['id']}/submit",
        headers=_csrf(client),
    )
    assert submitted.status_code == 200, submitted.text
    return submitted.json()


JD = """
Junior Developer
Requirements:
- Python
- PostgreSQL
Nice to have:
- Docker
"""


def test_roadmap_generate_is_ordered_idempotent_and_private(db):
    ids = _seed_catalogue(db)
    owner = _auth_client("roadmap-owner@example.test")
    other = _auth_client("roadmap-other@example.test")
    _declare(owner, ids["PostgreSQL"])
    _declare(owner, ids["Docker"])

    analysis = _analyze(owner, "Junior Developer", JD)
    created = owner.post(
        "/api/v1/roadmaps",
        json={"gap_analysis_id": analysis["id"]},
        headers=_csrf(owner),
    )
    assert created.status_code == 201, created.text
    roadmap = created.json()
    assert roadmap["gap_analysis_id"] == analysis["id"]
    assert roadmap["job_title"] == "Junior Developer"
    assert roadmap["company"] == "Acme"
    assert roadmap["total_items"] == 3
    assert roadmap["completed_items"] == 0
    assert roadmap["progress_percentage"] == 0

    items = roadmap["items"]
    assert [item["skill_name"] for item in items] == ["Python", "PostgreSQL", "Docker"]
    assert [item["order_index"] for item in items] == [1, 2, 3]
    assert [item["milestone"] for item in items] == [
        "Required skills",
        "Required skills",
        "Preferred skills",
    ]
    assert items[0]["type"] == "learning"
    assert items[0]["priority"] == "high"
    assert items[0]["requirement_type"] == "required"
    assert items[0]["skill_id"] == ids["Python"]
    assert items[0]["why_it_matters"]
    assert items[0]["recommended_action"]
    assert items[1]["type"] == "verification"
    assert items[1]["priority"] == "high"
    assert items[1]["requirement_type"] == "required"
    assert items[2]["type"] == "verification"
    assert items[2]["priority"] == "low"
    assert items[2]["requirement_type"] == "preferred"

    # Re-posting for the same gap analysis refreshes the same roadmap in place.
    again = owner.post(
        "/api/v1/roadmaps",
        json={"gap_analysis_id": analysis["id"]},
        headers=_csrf(owner),
    )
    assert again.status_code == 200
    refreshed = again.json()
    assert refreshed["id"] == roadmap["id"]
    assert [item["id"] for item in refreshed["items"]] == [item["id"] for item in items]
    assert len(refreshed["items"]) == 3

    listed = owner.get("/api/v1/roadmaps").json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == roadmap["id"]
    assert owner.get(f"/api/v1/roadmaps/{roadmap['id']}/items").json()[0]["skill_name"] == "Python"

    # Ownership is enforced for every roadmap endpoint.
    assert other.get("/api/v1/roadmaps").json() == {"items": [], "total": 0}
    assert other.get(f"/api/v1/roadmaps/{roadmap['id']}").status_code == 404
    assert other.get(f"/api/v1/roadmaps/{roadmap['id']}/items").status_code == 404
    assert other.post(
        f"/api/v1/roadmaps/{roadmap['id']}/refresh", headers=_csrf(other)
    ).status_code == 404
    assert other.post(
        "/api/v1/roadmaps", json={"gap_analysis_id": analysis["id"]}, headers=_csrf(other)
    ).status_code == 404
    assert other.patch(
        f"/api/v1/roadmap-items/{items[0]['id']}",
        json={"is_completed": True},
        headers=_csrf(other),
    ).status_code == 404

    # Completion toggles and progress.
    done = owner.patch(
        f"/api/v1/roadmap-items/{items[0]['id']}",
        json={"is_completed": True},
        headers=_csrf(owner),
    )
    assert done.status_code == 200
    assert done.json()["is_completed"] is True
    assert done.json()["completed_at"] is not None
    detail = owner.get(f"/api/v1/roadmaps/{roadmap['id']}").json()
    assert detail["completed_items"] == 1
    assert detail["progress_percentage"] == 33

    undone = owner.patch(
        f"/api/v1/roadmap-items/{items[0]['id']}",
        json={"is_completed": False},
        headers=_csrf(owner),
    )
    assert undone.status_code == 200
    assert undone.json()["is_completed"] is False
    assert undone.json()["completed_at"] is None
    # Extra fields are rejected.
    assert owner.patch(
        f"/api/v1/roadmap-items/{items[0]['id']}",
        json={"is_completed": True, "order_index": 99},
        headers=_csrf(owner),
    ).status_code == 422


def test_roadmap_ordering_covers_partial_and_preferred_groups(db):
    ids = _seed_catalogue(db)
    client = _auth_client("roadmap-order@example.test")
    _declare(client, ids["FastAPI"])
    _declare(client, ids["Docker"])

    jd = """
    Junior Developer
    Requirements:
    - Python
    - FastAPI
    - PostgreSQL
    Nice to have:
    - TypeScript
    - Docker
    """
    analysis = _analyze(client, "Junior Developer", jd)
    created = client.post(
        "/api/v1/roadmaps",
        json={"gap_analysis_id": analysis["id"]},
        headers=_csrf(client),
    )
    assert created.status_code == 201, created.text
    items = created.json()["items"]
    # required-missing, required-partial, preferred-missing, preferred-partial
    assert len(items) == 5
    assert {i["skill_name"] for i in items[:2]} == {"Python", "PostgreSQL"}
    assert {(i["requirement_type"], i["type"], i["priority"]) for i in items[:2]} == {
        ("required", "learning", "high")
    }
    assert (items[2]["skill_name"], items[2]["requirement_type"], items[2]["type"], items[2]["priority"]) == (
        "FastAPI", "required", "verification", "high"
    )
    assert (items[3]["skill_name"], items[3]["requirement_type"], items[3]["type"], items[3]["priority"]) == (
        "TypeScript", "preferred", "learning", "medium"
    )
    assert (items[4]["skill_name"], items[4]["requirement_type"], items[4]["type"], items[4]["priority"]) == (
        "Docker", "preferred", "verification", "low"
    )
    assert [i["milestone"] for i in items] == [
        "Required skills",
        "Required skills",
        "Required skills",
        "Preferred skills",
        "Preferred skills",
    ]
    assert [i["order_index"] for i in items] == [1, 2, 3, 4, 5]


def test_roadmap_refresh_reflects_verification_and_preserves_progress(db):
    ids = _seed_catalogue(db)
    client = _auth_client("roadmap-refresh@example.test")
    _declare(client, ids["PostgreSQL"], proficiency="intermediate")

    jd = """
    Junior Developer
    Requirements:
    - Python
    - PostgreSQL
    """
    analysis = _analyze(client, "Junior Developer", jd)
    roadmap = client.post(
        "/api/v1/roadmaps",
        json={"gap_analysis_id": analysis["id"]},
        headers=_csrf(client),
    ).json()
    python_item = next(i for i in roadmap["items"] if i["skill_name"] == "Python")
    postgres_item = next(i for i in roadmap["items"] if i["skill_name"] == "PostgreSQL")
    assert python_item["type"] == "learning"
    assert postgres_item["type"] == "verification"

    # Complete the Python learning step, then pass the Python assessment.
    assert client.patch(
        f"/api/v1/roadmap-items/{python_item['id']}",
        json={"is_completed": True},
        headers=_csrf(client),
    ).status_code == 200
    result = _take_assessment(client, ids["Python"], "beginner", 3)
    assert result["passed"] is True

    refreshed = client.post(
        f"/api/v1/roadmaps/{roadmap['id']}/refresh", headers=_csrf(client)
    )
    assert refreshed.status_code == 200, refreshed.text
    data = refreshed.json()
    # Python is now matched, so its completed step stays as history; PostgreSQL
    # is still partial and becomes the first active step. No duplicates.
    assert [i["skill_name"] for i in data["items"]] == ["PostgreSQL", "Python"]
    assert [i["order_index"] for i in data["items"]] == [1, 2]
    kept = data["items"][1]
    assert kept["id"] == python_item["id"]
    assert kept["is_completed"] is True
    assert kept["milestone"] == "Completed earlier"
    assert data["total_items"] == 2
    assert data["completed_items"] == 1
    assert data["progress_percentage"] == 50
    assert data["items"][0]["id"] == postgres_item["id"]

    # Pass PostgreSQL too, then refresh: its uncompleted step disappears.
    result = _take_assessment(client, ids["PostgreSQL"], "beginner", 2)
    assert result["passed"] is True
    final = client.post(
        f"/api/v1/roadmaps/{roadmap['id']}/refresh", headers=_csrf(client)
    ).json()
    assert [i["id"] for i in final["items"]] == [python_item["id"]]
    assert final["items"][0]["is_completed"] is True
    assert final["items"][0]["order_index"] == 1
    assert final["total_items"] == 1
    assert final["completed_items"] == 1
    assert final["progress_percentage"] == 100

    # Declared proficiency on PostgreSQL is preserved by assessment verification.
    skills = client.get("/api/v1/skills").json()
    by_name = {s["skill_name"]: s for s in skills}
    assert by_name["PostgreSQL"]["verified"] is True
    assert by_name["PostgreSQL"]["proficiency_level"] == "intermediate"
    assert by_name["PostgreSQL"]["acquisition_source"] == "self_learning"
    assert by_name["Python"]["verified"] is True
    assert by_name["Python"]["evidence_type"] == "assessment_verified"

    # A user with no remaining gaps gets a valid empty roadmap.
    jd_done = """
    Junior Developer
    Requirements:
    - Python
    - PostgreSQL
    """
    done_analysis = _analyze(client, "All matched", jd_done)
    empty = client.post(
        "/api/v1/roadmaps",
        json={"gap_analysis_id": done_analysis["id"]},
        headers=_csrf(client),
    )
    assert empty.status_code == 201
    assert empty.json()["items"] == []
    assert empty.json()["total_items"] == 0
    assert empty.json()["progress_percentage"] == 0


def test_roadmap_requires_gap_analysis_and_handles_deleted_analysis(db):
    ids = _seed_catalogue(db)
    owner = _auth_client("roadmap-gap-owner@example.test")
    other = _auth_client("roadmap-gap-other@example.test")
    anon = TestClient(create_app())

    assert anon.get("/api/v1/roadmaps").status_code == 401
    assert anon.post("/api/v1/roadmaps").status_code in (401, 403)

    # No gap analysis yet.
    none = owner.post("/api/v1/roadmaps", headers=_csrf(owner))
    assert none.status_code == 404
    assert "gap analysis" in none.json()["detail"].lower()
    # Missing CSRF.
    assert owner.post("/api/v1/roadmaps").status_code == 403
    assert owner.post("/api/v1/roadmaps", json={"gap_analysis_id": "bogus"}, headers=_csrf(owner)).status_code == 404
    assert owner.post("/api/v1/roadmaps", json={"gap_analysis_id": str(uuid.uuid4())}, headers=_csrf(owner)).status_code == 404

    analysis = _analyze(owner, "Junior Developer", JD)
    assert other.post(
        "/api/v1/roadmaps", json={"gap_analysis_id": analysis["id"]}, headers=_csrf(other)
    ).status_code == 404

    roadmap = owner.post(
        "/api/v1/roadmaps", json={"gap_analysis_id": analysis["id"]}, headers=_csrf(owner)
    ).json()
    # Deleting the gap analysis keeps roadmap steps (gap_analysis_id set null).
    deleted = owner.delete(f"/api/v1/gap-analysis/{analysis['id']}", headers=_csrf(owner))
    assert deleted.status_code == 204
    kept = owner.get(f"/api/v1/roadmaps/{roadmap['id']}")
    assert kept.status_code == 200
    body = kept.json()
    assert body["gap_analysis_id"] is None
    assert len(body["items"]) == 3
    gone = owner.post(
        f"/api/v1/roadmaps/{roadmap['id']}/refresh", headers=_csrf(owner)
    )
    assert gone.status_code == 409
