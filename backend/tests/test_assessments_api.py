import uuid

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.database.connection import get_session
from app.main import create_app
from app.models import (
    AssessmentAttempt,
    AssessmentAttemptAnswer,
    AssessmentOption,
    AssessmentQuestion,
    Skill,
    SkillCategory,
)
from app.services.assessment_seed import seed_assessment_bank


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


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


def _auth_client(email="learner@example.test"):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Assessment Tester", "email": email, "password": "Password1"},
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


def _options(question_id, correct=None):
    session = get_session()
    query = select(AssessmentOption).where(
        AssessmentOption.question_id == uuid.UUID(question_id)
    )
    if correct is not None:
        query = query.where(AssessmentOption.is_correct.is_(correct))
    rows = session.scalars(query.order_by(AssessmentOption.display_order)).all()
    session.close()
    return rows


def _submit(client, attempt_id, payload=None):
    return client.post(
        f"/api/v1/assessments/attempts/{attempt_id}/submit",
        json=payload or {},
        headers=_csrf(client),
    )


def _all_keys(value):
    if isinstance(value, dict):
        for key, child in value.items():
            yield key
            yield from _all_keys(child)
    elif isinstance(value, list):
        for child in value:
            yield from _all_keys(child)


def test_catalogue_groups_available_assessments(db):
    _seed(db)
    response = TestClient(create_app()).get("/api/v1/assessments/catalogue")
    assert response.status_code == 200
    data = response.json()
    assert data["questions_per_attempt"] == 3
    names = {item["skill_name"] for item in data["skills"]}
    assert {"Python", "PostgreSQL"} <= names
    python = next(item for item in data["skills"] if item["skill_name"] == "Python")
    assert {item["difficulty"] for item in python["difficulties"]} == {
        "beginner",
        "intermediate",
        "advanced",
    }
    assert all(item["available"] for item in python["difficulties"])
    assert all(item["question_count"] == 3 for item in python["difficulties"])


def test_skill_detail_and_unavailable_state(db):
    skills = _seed(db)
    client = TestClient(create_app())

    detail = client.get(f"/api/v1/assessments/{skills['Python']}")
    assert detail.status_code == 200
    assert detail.json()["skill_name"] == "Python"

    session = get_session()
    bare = Skill(name="Bare Skill", normalized_name="bare skill")
    session.add(bare)
    session.commit()
    bare_id = str(bare.id)
    session.close()

    bare_detail = client.get(f"/api/v1/assessments/{bare_id}")
    assert bare_detail.status_code == 200
    assert all(
        not item["available"] and item["question_count"] == 0
        for item in bare_detail.json()["difficulties"]
    )

    assert client.get(f"/api/v1/assessments/{uuid.uuid4()}").status_code == 404
    assert client.get("/api/v1/assessments/not-a-uuid").status_code == 404


def test_start_requires_auth_and_csrf(db):
    skills = _seed(db)
    anonymous = TestClient(create_app())
    assert (
        anonymous.post(
            f"/api/v1/assessments/{skills['Python']}/start",
            json={"difficulty": "beginner"},
            headers=_csrf(anonymous),
        ).status_code
        == 401
    )

    client = _auth_client("csrf-start@example.test")
    response = client.post(
        f"/api/v1/assessments/{skills['Python']}/start",
        json={"difficulty": "beginner"},
    )
    assert response.status_code == 403


def test_start_creates_three_questions_without_answer_keys(db):
    skills = _seed(db)
    client = _auth_client("start@example.test")
    response = _start(client, skills["Python"])
    assert response.status_code == 201
    data = response.json()
    assert data["status"] == "in_progress"
    assert data["total_questions"] == 3
    assert len(data["questions"]) == 3
    assert len({item["id"] for item in data["questions"]}) == 3
    for question in data["questions"]:
        assert question["selected_option_id"] is None
        assert len(question["options"]) == 4
        assert len({option["option_text"] for option in question["options"]}) == 4
    keys = set(_all_keys(data))
    assert "is_correct" not in keys
    assert "explanation" not in keys
    assert "correct_option_id" not in keys


def test_start_resumes_existing_in_progress_attempt(db):
    skills = _seed(db)
    client = _auth_client("resume@example.test")
    first = _start(client, skills["Python"])
    second = _start(client, skills["Python"])
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]

    session = get_session()
    count = session.scalar(
        select(func.count(AssessmentAttempt.id)).where(
            AssessmentAttempt.status == "in_progress"
        )
    )
    session.close()
    assert count == 1


def test_insufficient_questions_marked_unavailable(db):
    skills = _seed(db)
    session = get_session()
    beginner_ids = session.scalars(
        select(AssessmentQuestion.id)
        .where(
            AssessmentQuestion.skill_id == uuid.UUID(skills["Python"]),
            AssessmentQuestion.difficulty == "beginner",
        )
        .order_by(AssessmentQuestion.id)
    ).all()
    for question_id in beginner_ids[:2]:
        question = session.get(AssessmentQuestion, question_id)
        question.is_active = False
    session.commit()
    session.close()

    catalogue = TestClient(create_app()).get("/api/v1/assessments/catalogue").json()
    python = next(item for item in catalogue["skills"] if item["skill_name"] == "Python")
    beginner = next(
        item for item in python["difficulties"] if item["difficulty"] == "beginner"
    )
    assert beginner["available"] is False
    assert beginner["question_count"] == 1

    client = _auth_client("insufficient@example.test")
    response = _start(client, skills["Python"], "beginner")
    assert response.status_code == 409


def test_answer_save_update_and_validation(db):
    skills = _seed(db)
    client = _auth_client("answers@example.test")
    started = _start(client, skills["Python"]).json()
    question = started["questions"][0]
    correct = _options(question["id"], correct=True)[0]
    wrong = _options(question["id"], correct=False)[0]

    saved = _answer(client, started["id"], question["id"], str(correct.id))
    assert saved.status_code == 200
    assert saved.json()["answered_count"] == 1
    assert "is_correct" not in saved.json()

    changed = _answer(client, started["id"], question["id"], str(wrong.id))
    assert changed.status_code == 200
    assert changed.json()["selected_option_id"] == str(wrong.id)

    session = get_session()
    answers = session.scalars(
        select(AssessmentAttemptAnswer).where(
            AssessmentAttemptAnswer.attempt_id == uuid.UUID(started["id"])
        )
    ).all()
    session.close()
    assert len(answers) == 1
    assert str(answers[0].selected_option_id) == str(wrong.id)

    other_option = _options(started["questions"][1]["id"], correct=True)[0]
    assert (
        _answer(client, started["id"], question["id"], str(other_option.id)).status_code
        == 400
    )
    assert (
        _answer(client, started["id"], str(uuid.uuid4()), str(correct.id)).status_code
        == 400
    )
    assert (
        _answer(client, started["id"], "not-a-uuid", str(correct.id)).status_code == 422
    )


def test_cross_user_attempt_access_denied(db):
    skills = _seed(db)
    owner = _auth_client("owner-a@example.test")
    other = _auth_client("owner-b@example.test")
    started = _start(owner, skills["Python"]).json()
    question = started["questions"][0]
    option = _options(question["id"], correct=True)[0]

    assert other.get(f"/api/v1/assessments/attempts/{started['id']}").status_code == 404
    assert (
        _answer(other, started["id"], question["id"], str(option.id)).status_code == 404
    )
    assert _submit(other, started["id"]).status_code == 404
    assert (
        other.get(f"/api/v1/assessments/attempts/{started['id']}/result").status_code
        == 404
    )
    assert other.get("/api/v1/assessments/attempts").json()["items"] == []


def test_submit_scores_server_side_and_persists(db):
    skills = _seed(db)
    client = _auth_client("scoring@example.test")
    started = _start(client, skills["Python"]).json()
    first, second, _third = started["questions"]

    correct = _options(first["id"], correct=True)[0]
    wrong = _options(second["id"], correct=False)[0]
    assert _answer(client, started["id"], first["id"], str(correct.id)).status_code == 200
    assert _answer(client, started["id"], second["id"], str(wrong.id)).status_code == 200

    response = _submit(
        client,
        started["id"],
        {"correct_answers": 99, "score_percentage": 100, "total_questions": 99},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["correct_answers"] == 1
    assert data["total_questions"] == 3
    assert data["score_percentage"] == 33.33
    assert data["status"] == "submitted"
    assert data["time_taken_seconds"] >= 0

    session = get_session()
    attempt = session.get(AssessmentAttempt, uuid.UUID(started["id"]))
    assert attempt.status == "submitted"
    assert attempt.correct_answers == 1
    assert attempt.score_percentage == 33.33
    assert attempt.submitted_at is not None
    session.close()

    attempt_response = client.get(f"/api/v1/assessments/attempts/{started['id']}")
    assert attempt_response.status_code == 200
    assert attempt_response.json()["status"] == "submitted"
    keys = set(_all_keys(attempt_response.json()))
    assert "is_correct" not in keys
    assert "explanation" not in keys
    assert "correct_option_id" not in keys


def test_result_review_requires_submission_and_explains_answers(db):
    skills = _seed(db)
    client = _auth_client("result@example.test")
    started = _start(client, skills["Python"]).json()
    first, second, third = started["questions"]
    correct = _options(first["id"], correct=True)[0]
    wrong = _options(second["id"], correct=False)[0]
    _answer(client, started["id"], first["id"], str(correct.id))
    _answer(client, started["id"], second["id"], str(wrong.id))
    # third question is intentionally unanswered

    early = client.get(f"/api/v1/assessments/attempts/{started['id']}/result")
    assert early.status_code == 409

    assert _submit(client, started["id"]).status_code == 200
    result = client.get(f"/api/v1/assessments/attempts/{started['id']}/result")
    assert result.status_code == 200
    data = result.json()
    assert data["correct_answers"] == 1
    assert data["score_percentage"] == 33.33
    assert len(data["questions"]) == 3
    assert all(question["explanation"] for question in data["questions"])
    by_id = {question["id"]: question for question in data["questions"]}
    assert by_id[first["id"]]["is_correct"] is True
    assert by_id[first["id"]]["selected_option_id"] == str(correct.id)
    assert by_id[second["id"]]["is_correct"] is False
    assert by_id[third["id"]]["selected_option_id"] is None
    assert by_id[third["id"]]["is_correct"] is False
    for question in data["questions"]:
        correct_options = [
            option for option in question["options"] if option["is_correct"]
        ]
        assert len(correct_options) == 1
        assert correct_options[0]["id"] == question["correct_option_id"]


def test_submitted_attempt_cannot_be_modified_or_resubmitted(db):
    skills = _seed(db)
    client = _auth_client("immutable@example.test")
    started = _start(client, skills["Python"]).json()
    question = started["questions"][0]
    option = _options(question["id"], correct=True)[0]
    assert _answer(client, started["id"], question["id"], str(option.id)).status_code == 200
    assert _submit(client, started["id"]).status_code == 200

    other_option = _options(question["id"], correct=False)[0]
    assert (
        _answer(client, started["id"], question["id"], str(other_option.id)).status_code
        == 409
    )
    assert _submit(client, started["id"]).status_code == 409


def test_history_is_paginated_and_private(db):
    skills = _seed(db)
    owner = _auth_client("history-a@example.test")
    other = _auth_client("history-b@example.test")

    first = _start(owner, skills["Python"]).json()
    assert _submit(owner, first["id"]).status_code == 200
    second = _start(owner, skills["PostgreSQL"]).json()
    assert _submit(owner, second["id"]).status_code == 200

    history = owner.get(
        "/api/v1/assessments/attempts", params={"limit": 1, "offset": 0}
    )
    assert history.status_code == 200
    data = history.json()
    assert data["total"] == 2
    assert len(data["items"]) == 1
    assert data["limit"] == 1 and data["offset"] == 0

    second_page = owner.get(
        "/api/v1/assessments/attempts", params={"limit": 1, "offset": 1}
    ).json()
    assert len(second_page["items"]) == 1
    assert second_page["items"][0]["id"] != data["items"][0]["id"]

    other_attempt = _start(other, skills["Python"], "intermediate").json()
    other_history = other.get("/api/v1/assessments/attempts").json()
    assert other_history["total"] == 1
    assert other_history["items"][0]["id"] == other_attempt["id"]
    assert other_history["items"][0]["id"] not in {
        item["id"] for item in data["items"] + second_page["items"]
    }


def test_start_and_answer_validation(db):
    skills = _seed(db)
    client = _auth_client("validation@example.test")
    assert (
        client.post(
            f"/api/v1/assessments/{skills['Python']}/start",
            json={"difficulty": "expert"},
            headers=_csrf(client),
        ).status_code
        == 422
    )
    assert _start(client, str(uuid.uuid4())).status_code == 404
    started = _start(client, skills["Python"]).json()
    assert _answer(client, started["id"], str(uuid.uuid4()), str(uuid.uuid4())).status_code == 400


def test_seed_is_idempotent(db):
    _seed(db)
    session = get_session()
    before_questions = session.scalar(select(func.count(AssessmentQuestion.id)))
    before_options = session.scalar(select(func.count(AssessmentOption.id)))
    before_correct = session.scalar(
        select(func.count(AssessmentOption.id)).where(AssessmentOption.is_correct)
    )
    result = seed_assessment_bank(session)
    after_questions = session.scalar(select(func.count(AssessmentQuestion.id)))
    after_options = session.scalar(select(func.count(AssessmentOption.id)))
    after_correct = session.scalar(
        select(func.count(AssessmentOption.id)).where(AssessmentOption.is_correct)
    )
    session.close()

    assert result["questions_added"] == 0
    assert result["options_added"] == 0
    assert before_questions == after_questions == 18
    assert before_options == after_options == 72
    assert before_correct == after_correct == 18
