import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database.connection import get_session
from app.main import create_app
from app.models import (
    AssessmentAttempt,
    AssessmentOption,
    Skill,
    SkillCategory,
    User,
    UserSkill,
)
from app.services.assessment_seed import seed_assessment_bank


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def _seed(db):
    session = get_session()
    category = SkillCategory(name="Programming Languages")
    session.add(category)
    session.flush()
    skills = {}
    for name in ("Python", "PostgreSQL"):
        skill = Skill(
            name=name,
            normalized_name=name.lower(),
            category="Programming Languages",
            category_id=category.id,
        )
        session.add(skill)
        session.flush()
        skills[name] = str(skill.id)
    session.commit()
    seed_assessment_bank(session)
    session.close()
    return skills


def _auth_client(email="verify@example.test"):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Verification Tester", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def _start(client, skill_id, difficulty="beginner"):
    return client.post(
        f"/api/v1/assessments/{skill_id}/start",
        json={"difficulty": difficulty},
        headers=_csrf(client),
    )


def _answer(client, attempt_id, question_id, option_id):
    return client.post(
        f"/api/v1/assessments/attempts/{attempt_id}/answers",
        json={"question_id": question_id, "selected_option_id": option_id},
        headers=_csrf(client),
    )


def _option_id(question_id, correct):
    session = get_session()
    query = select(AssessmentOption).where(
        AssessmentOption.question_id == uuid.UUID(question_id),
        AssessmentOption.is_correct.is_(correct),
    )
    option = session.scalars(query.order_by(AssessmentOption.display_order)).first()
    session.close()
    return str(option.id)


def _submit(client, attempt_id):
    return client.post(
        f"/api/v1/assessments/attempts/{attempt_id}/submit",
        headers=_csrf(client),
    )


def _take(client, skill_id, difficulty, correct_count):
    started = _start(client, skill_id, difficulty).json()
    for index, question in enumerate(started["questions"]):
        correct = index < correct_count
        response = _answer(
            client,
            started["id"],
            question["id"],
            _option_id(question["id"], correct),
        )
        assert response.status_code == 200
    submitted = _submit(client, started["id"])
    assert submitted.status_code == 200
    return started["id"], submitted.json()


def _user_id(email):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    session.close()
    return user.id


def _add_declared(client, skill_id, **overrides):
    payload = {
        "skill_id": skill_id,
        "proficiency_level": "beginner",
        "acquisition_source": "self_learning",
        "years_of_experience": 1,
        "evidence_url": "https://example.com/profile",
        "notes": "My declared note",
    }
    payload.update(overrides)
    return client.post("/api/v1/skills", json=payload, headers=_csrf(client))


def test_catalogue_and_detail_expose_pass_threshold(db):
    skills = _seed(db)
    client = TestClient(create_app())
    catalogue = client.get("/api/v1/assessments/catalogue")
    assert catalogue.status_code == 200
    assert catalogue.json()["pass_threshold"] == 60.0
    detail = client.get(f"/api/v1/assessments/{skills['Python']}")
    assert detail.status_code == 200
    assert detail.json()["pass_threshold"] == 60.0


def test_pass_creates_assessment_verified_skill(db):
    skills = _seed(db)
    client = _auth_client("pass@example.test")

    attempt_id, submitted = _take(client, skills["Python"], "intermediate", 2)
    assert submitted["score_percentage"] == 66.67
    assert submitted["passed"] is True
    assert submitted["pass_threshold"] == 60.0

    listed = client.get("/api/v1/skills").json()
    assert len(listed) == 1
    record = listed[0]
    assert record["skill_name"] == "Python"
    assert record["proficiency_level"] == "intermediate"
    assert record["acquisition_source"] == "other"
    assert record["evidence_type"] == "assessment_verified"
    assert record["source"] == "assessment:intermediate"
    assert record["confidence"] == 67
    assert record["verified"] is True

    result = client.get(f"/api/v1/assessments/attempts/{attempt_id}/result").json()
    assert result["passed"] is True
    assert result["pass_threshold"] == 60.0

    history = client.get("/api/v1/assessments/attempts").json()
    assert history["pass_threshold"] == 60.0
    assert history["items"][0]["passed"] is True


def test_failed_attempt_does_not_verify_or_add_skill(db):
    skills = _seed(db)
    client = _auth_client("fail@example.test")

    attempt_id, submitted = _take(client, skills["Python"], "beginner", 1)
    assert submitted["score_percentage"] == 33.33
    assert submitted["passed"] is False
    assert client.get("/api/v1/skills").json() == []
    result = client.get(f"/api/v1/assessments/attempts/{attempt_id}/result").json()
    assert result["passed"] is False

    added = _add_declared(client, skills["Python"])
    assert added.status_code == 201
    assert added.json()["verified"] is False
    assert added.json()["evidence_type"] is None
    history = client.get("/api/v1/assessments/attempts").json()
    assert history["items"][0]["passed"] is False


def test_pass_upgrades_declared_skill_without_overwriting_declarations(db):
    skills = _seed(db)
    client = _auth_client("upgrade@example.test")
    declared = _add_declared(
        client,
        skills["Python"],
        proficiency_level="advanced",
        acquisition_source="academic",
        years_of_experience=3,
    ).json()
    assert declared["verified"] is False

    _, submitted = _take(client, skills["Python"], "beginner", 3)
    assert submitted["passed"] is True

    listed = client.get("/api/v1/skills").json()
    assert len(listed) == 1
    record = listed[0]
    assert record["id"] == declared["id"]
    assert record["proficiency_level"] == "advanced"
    assert record["acquisition_source"] == "academic"
    assert record["years_of_experience"] == 3
    assert record["evidence_url"] == "https://example.com/profile"
    assert record["notes"] == "My declared note"
    assert record["evidence_type"] == "assessment_verified"
    assert record["source"] == "assessment:beginner"
    assert record["confidence"] == 100
    assert record["verified"] is True

    # A later failed retake must not revoke existing verification.
    _, failed = _take(client, skills["Python"], "beginner", 1)
    assert failed["passed"] is False
    after_fail = client.get(f"/api/v1/skills/{declared['id']}").json()
    assert after_fail["verified"] is True
    assert after_fail["confidence"] == 100
    assert after_fail["source"] == "assessment:beginner"


def test_verification_keeps_stronger_result_and_higher_difficulty_tiebreak(db):
    skills = _seed(db)
    client = _auth_client("best@example.test")

    _, first = _take(client, skills["Python"], "beginner", 2)
    assert first["score_percentage"] == 66.67
    record = client.get("/api/v1/skills").json()[0]
    assert record["confidence"] == 67
    assert record["source"] == "assessment:beginner"

    _, second = _take(client, skills["Python"], "intermediate", 3)
    assert second["passed"] is True
    record = client.get("/api/v1/skills").json()[0]
    assert record["confidence"] == 100
    assert record["source"] == "assessment:intermediate"
    # Auto-created proficiency stays as originally stored; verification upgrades
    # only evidence metadata once the profile record exists.
    assert record["proficiency_level"] == "beginner"

    # Equal score at an easier difficulty keeps the stronger prior verification.
    _take(client, skills["Python"], "beginner", 3)
    record = client.get("/api/v1/skills").json()[0]
    assert record["confidence"] == 100
    assert record["source"] == "assessment:intermediate"

    # A lower score never downgrades verification metadata.
    _, worse = _take(client, skills["Python"], "advanced", 2)
    assert worse["passed"] is True
    record = client.get("/api/v1/skills").json()[0]
    assert record["confidence"] == 100
    assert record["source"] == "assessment:intermediate"
    assert record["proficiency_level"] == "beginner"


def test_verification_is_isolated_per_user_and_cannot_be_forged(db):
    skills = _seed(db)
    learner = _auth_client("learner-a@example.test")
    other = _auth_client("learner-b@example.test")

    attempt_id, _ = _take(learner, skills["Python"], "beginner", 3)
    assert learner.get("/api/v1/skills").json()[0]["verified"] is True
    assert other.get("/api/v1/skills").json() == []

    # Another learner cannot submit or read the attempt.
    assert _submit(other, attempt_id).status_code == 404
    assert other.get(f"/api/v1/assessments/attempts/{attempt_id}").status_code == 404
    assert other.get(f"/api/v1/assessments/attempts/{attempt_id}/result").status_code == 404

    # Another learner's declared skill stays self-declared.
    declared = _add_declared(other, skills["Python"])
    assert declared.status_code == 201
    assert declared.json()["verified"] is False

    # Clients cannot supply verification metadata on create or update.
    forged = _add_declared(
        other,
        skills["PostgreSQL"],
        evidence_type="assessment_verified",
    )
    assert forged.status_code == 422
    forged_verified = _add_declared(other, skills["PostgreSQL"], verified=True)
    assert forged_verified.status_code == 422
    forged_confidence = _add_declared(
        other, skills["PostgreSQL"], evidence_type="assessment_verified", confidence=100
    )
    assert forged_confidence.status_code == 422
    record_id = declared.json()["id"]
    for extra in (
        {"evidence_type": "assessment_verified"},
        {"source": "assessment:beginner"},
        {"confidence": 100},
        {"verified": True},
    ):
        response = other.patch(
            f"/api/v1/skills/{record_id}",
            json={"notes": "ok", **extra},
            headers=_csrf(other),
        )
        assert response.status_code == 422
    still = other.get(f"/api/v1/skills/{record_id}").json()
    assert still["verified"] is False
    assert still["notes"] == "My declared note"


def test_legacy_submitted_attempt_passed_flag_is_derived_from_score(db):
    skills = _seed(db)
    client = _auth_client("legacy@example.test")
    session = get_session()
    user = session.scalar(select(User).where(User.email == "legacy@example.test"))
    attempt = AssessmentAttempt(
        user_id=user.id,
        skill_id=uuid.UUID(skills["Python"]),
        difficulty="beginner",
        total_questions=3,
        correct_answers=2,
        score_percentage=66.67,
        status="submitted",
        started_at=datetime.now(timezone.utc),
        submitted_at=datetime.now(timezone.utc),
        time_taken_seconds=60,
    )
    session.add(attempt)
    session.commit()
    session.close()

    history = client.get("/api/v1/assessments/attempts").json()
    assert history["items"][0]["passed"] is True
    assert history["items"][0]["score_percentage"] == 66.67
    # Existing history is not rewritten by simply reading it.
    session = get_session()
    stored = session.scalar(select(AssessmentAttempt).where(AssessmentAttempt.id == attempt.id))
    assert stored.score_percentage == 66.67
    assert session.scalars(select(UserSkill)).all() == []
    session.close()
