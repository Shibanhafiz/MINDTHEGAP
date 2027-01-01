"""Regression tests for deterministic, fact-preserving resume rewriting."""

import json
import re
import uuid
from types import SimpleNamespace

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Resume
from app.services.resume_rewrite import generate_rewrite
from test_resume_api import (
    _create_job_description,
    _csrf,
    _get_user_id,
    _make_docx_bytes,
    _signup_and_login,
    _upload_resume,
)


REALISTIC_STRUCTURED = {
    "professional_summary": (
        "I am a results-driven and results-driven backend engineer. "
        "I was responsible for building APIs. good at Python and SQL."
    ),
    "work_experience": [
        "Developer at Acme, 2021-2024",
        "I was responsible for maintaining the internal API and fixing bugs in the billing service.",
        "worked on database migrations and wrote documentation for 3 endpoints",
    ],
    "projects": [
        "Inventory Dashboard",
        "I used Python Flask and PostgreSQL to made a dashboard for tracking inventory.",
        "helped build the authentication module with JWT",
    ],
    "skills": ["Python", "SQL", "Flask", "Docker", "python", "Communication", "Teamwork"],
    "achievements": [
        "I got 1st place in the 2023 campus hackathon",
        "was awarded a merit scholarship for 2022",
    ],
    "certifications": ["AWS Certified Cloud Practitioner", "Scrum Master"],
    "education": ["BSc Computer Science, State University, 2023"],
}

REALISTIC_TEXT = "\n".join(
    [str(value) for values in REALISTIC_STRUCTURED.values()
     for value in (values if isinstance(values, list) else [values])]
)


def _resume(structured=None, text=None):
    data = REALISTIC_STRUCTURED if structured is None else structured
    return SimpleNamespace(
        structured_data=json.dumps(data),
        extracted_text=REALISTIC_TEXT if text is None else text,
    )


def _job_description():
    return SimpleNamespace(
        title="Backend Engineer",
        raw_text="Seeking Python SQL FastAPI Docker experience. Kubernetes and Rust are a plus.",
        extracted_skills={"skills": ["Python", "SQL", "FastAPI", "Docker", "Kubernetes", "Rust"]},
    )


def _analysis():
    return SimpleNamespace(
        keyword_analysis={"matched": ["Python", "SQL", "Docker"], "missing": ["Kubernetes", "Rust"]},
        skill_matches={"matched": ["Python"], "missing": ["Kubernetes", "Rust"]},
        compatibility_score=68.5,
    )


def _digits(text):
    return re.findall(r"\d+", text)


def _tokens(text):
    return re.findall(r"[A-Za-z0-9+#.]+", text.lower())


def test_summary_meaningful_improvement_preserves_facts():
    result = generate_rewrite(_resume(), None, "professional_summary")

    original = result["original_content"]
    rewritten = result["rewritten_content"]
    assert rewritten != original
    assert "I am" not in rewritten
    assert rewritten.lower().count("results-driven") == 1
    assert "Built APIs." in rewritten
    assert "Skilled in Python and SQL." in rewritten
    assert rewritten[0].isupper() and rewritten.endswith(".")
    assert "removed_first_person" in result["change_tags"]
    assert "removed_repetitive_wording" in result["change_tags"]
    assert "strengthened_action_verbs" in result["change_tags"]
    assert "improved_tone" in result["change_tags"]
    titles = [e["title"] for e in result["explanations"]]
    assert "Removed first-person filler" in titles
    assert "Removed repetitive wording" in titles
    assert "Strengthened action verbs" in titles
    assert "Content review" not in titles


def test_work_experience_improves_verbs_without_new_factual_claims():
    result = generate_rewrite(_resume(), None, "work_experience")
    original, rewritten = result["original_content"], result["rewritten_content"]

    assert rewritten != original
    assert "Developer at Acme, 2021-2024" in rewritten
    assert "Maintained the internal API and resolved bugs in the billing service." in rewritten
    assert "Contributed to database migrations and wrote documentation for 3 endpoints." in rewritten
    assert _digits(rewritten) == _digits(original)
    assert "strengthened_action_verbs" in result["change_tags"]
    assert "removed_first_person" in result["change_tags"]
    assert any(e["title"] == "Strengthened action verbs" for e in result["explanations"])


def test_project_descriptions_improve_clarity_and_preserve_technologies():
    result = generate_rewrite(_resume(), None, "project_descriptions")
    original, rewritten = result["original_content"], result["rewritten_content"]

    assert rewritten != original
    assert "Inventory Dashboard" in rewritten
    for technology in ("Python", "Flask", "PostgreSQL", "JWT"):
        assert technology in rewritten
    assert "to build a dashboard for tracking inventory" in rewritten
    assert "Contributed to building the authentication module with JWT." in rewritten
    assert _digits(rewritten) == _digits(original)


def test_skills_are_grouped_and_never_invented():
    jd = _job_description()
    result = generate_rewrite(_resume(), jd, "skills")
    original, rewritten = result["original_content"], result["rewritten_content"]

    assert rewritten != original
    assert "Technical Skills:" in rewritten
    assert "Other Skills:" in rewritten
    original_skills = {s.strip().lower() for s in original.split(",")}
    rewritten_skills = {
        s.strip().lower()
        for line in rewritten.splitlines()
        for s in line.split(":", 1)[-1].split(",")
        if line.strip()
    }
    assert rewritten_skills == original_skills
    for unsupported in ("Kubernetes", "Rust", "FastAPI"):
        assert unsupported not in rewritten
    assert "grouped_skills" in result["change_tags"]
    assert "removed_duplicate_skills" in result["change_tags"]


def test_achievements_do_not_acquire_fabricated_metrics():
    result = generate_rewrite(_resume(), None, "achievements")
    original, rewritten = result["original_content"], result["rewritten_content"]

    assert rewritten != original
    assert "Earned 1st place in the 2023 campus hackathon." in rewritten
    assert "Received a merit scholarship for 2022" in rewritten
    assert _digits(rewritten) == _digits(original)
    assert "%" not in rewritten
    assert "increased" not in rewritten.lower()


def test_education_and_certification_details_remain_factual():
    result = generate_rewrite(_resume(), None, "certifications_education")
    original, rewritten = result["original_content"], result["rewritten_content"]

    assert rewritten != original
    assert "Certifications" in rewritten and "Education" in rewritten
    for fact in (
        "AWS Certified Cloud Practitioner",
        "Scrum Master",
        "BSc Computer Science",
        "State University",
        "2023",
    ):
        assert fact in rewritten
    assert _tokens(rewritten) == _tokens(original)
    assert "formatted_credentials" in result["change_tags"]


def test_supported_jd_keywords_used_without_claiming_unsupported_ones():
    jd, analysis = _job_description(), _analysis()

    summary = generate_rewrite(_resume(), jd, "professional_summary", analysis)
    assert "Docker" in summary["rewritten_content"]
    assert "Kubernetes" not in summary["rewritten_content"]
    assert "Rust" not in summary["rewritten_content"]
    assert "Highlighted supported keywords" in [e["title"] for e in summary["explanations"]]
    guidance = [e for e in summary["explanations"] if e["category"] == "guidance"]
    assert guidance and "not inserted" in guidance[0]["description"].lower()
    desc = guidance[0]["description"].lower()
    assert "kubernetes" in desc and "rust" in desc

    skills = generate_rewrite(_resume(), jd, "skills", analysis)
    assert "Kubernetes" not in skills["rewritten_content"]
    assert "Rust" not in skills["rewritten_content"]
    assert skills["rewritten_content"].startswith("Technical Skills: Python, SQL, Docker")
    assert "Prioritized relevant existing skills" in [e["title"] for e in skills["explanations"]]


def test_missing_content_is_handled_safely():
    empty = generate_rewrite(_resume(structured={}), _job_description(), "professional_summary")
    assert empty["original_content"] == ""
    assert empty["rewritten_content"] == ""
    assert empty["explanations"][0]["title"] == "No content available"

    partial = generate_rewrite(
        _resume(structured={"professional_summary": "Backend engineer."}),
        None,
        "certifications_education",
    )
    assert partial["rewritten_content"] == ""
    assert partial["explanations"][0]["title"] == "No content available"


def test_already_strong_content_is_not_unnecessarily_rewritten():
    strong = {
        "professional_summary": (
            "Backend engineer with 3 years of experience building Python APIs. "
            "Skilled in SQL, Docker and RESTful design."
        ),
        "work_experience": [
            "Developer at Acme, 2021-2024",
            "Maintained the internal API and resolved billing defects.",
            "Contributed to database migrations and documented 3 endpoints.",
        ],
        # Already in the engine's canonical grouped format.
        "skills": ["Technical Skills: Python, SQL", "Other Skills: Communication"],
    }
    for section in ("professional_summary", "work_experience", "skills"):
        result = generate_rewrite(_resume(structured=strong), None, section)
        assert result["rewritten_content"].strip() == result["original_content"].strip(), section
        assert result["explanations"] == [{
            "category": "no_change",
            "title": "Content review",
            "description": (
                "The original wording already met clarity and presentation checks; "
                "no unnecessary rewrite was applied."
            ),
        }]


def test_all_six_sections_improve_and_explanations_reflect_actual_changes():
    for section in (
        "professional_summary",
        "work_experience",
        "project_descriptions",
        "skills",
        "achievements",
        "certifications_education",
    ):
        result = generate_rewrite(_resume(), None, section)
        assert result["section"] == section
        assert result["rewritten_content"].strip() != result["original_content"].strip(), section
        assert result["change_tags"], section
        assert all(e["category"] != "no_change" for e in result["explanations"]), section
        # Legacy misleading explanation must not appear.
        assert all(e["title"] != "Skill presentation" for e in result["explanations"]), section
        for e in result["explanations"]:
            assert e["title"] and e["description"]


def test_api_preserves_auth_csrf_ownership_and_all_six_sections(client, db):
    owner = _signup_and_login("quality-owner@example.com")
    other = _signup_and_login("quality-other@example.com")
    upload = _upload_resume(owner)
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    # Replace structured_data with a realistic six-section fixture for API verification.
    with Session(db) as session:
        resume = session.scalar(select(Resume).where(Resume.id == uuid.UUID(resume_id)))
        resume.structured_data = json.dumps(REALISTIC_STRUCTURED)
        resume.extracted_text = REALISTIC_TEXT
        session.commit()

    owner_id = _get_user_id(db, "quality-owner@example.com")
    _create_job_description(db, user_id=owner_id)

    assert client.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
        headers=_csrf(client),
    ).status_code == 401
    assert owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
    ).status_code == 403
    assert owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "invalid_section"},
        headers=_csrf(owner),
    ).status_code == 422
    assert other.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
        headers=_csrf(other),
    ).status_code == 404

    for section in (
        "professional_summary",
        "work_experience",
        "project_descriptions",
        "skills",
        "achievements",
        "certifications_education",
    ):
        resp = owner.post(
            "/api/v1/resume-rewrites/",
            json={"resume_id": resume_id, "section": section},
            headers=_csrf(owner),
        )
        assert resp.status_code == 201, f"{section}: {resp.text}"
        body = resp.json()
        assert body["section"] == section
        assert body["original_content"].strip() != body["rewritten_content"].strip()
        assert body["generation_metadata"]["generated_deterministically"] is True
        assert body["generation_metadata"]["engine"] == "deterministic-section-rules"
        assert isinstance(body["generation_metadata"]["change_categories"], list)
