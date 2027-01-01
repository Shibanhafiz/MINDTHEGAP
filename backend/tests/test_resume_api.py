from io import BytesIO

from docx import Document
from fastapi.testclient import TestClient

from app.main import create_app


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _signup_and_login(email: str) -> TestClient:
    client = TestClient(create_app())
    reg = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Resume User", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    assert login.status_code == 200
    return client


def _make_docx_bytes(text: str = "Jane Doe\nPython developer\nSkills: Python SQL") -> bytes:
    doc = Document()
    for line in text.split("\n"):
        doc.add_paragraph(line)
    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _upload_resume(client: TestClient, *, filename: str = "resume.docx", data: bytes | None = None):
    payload = data if data is not None else _make_docx_bytes()
    return client.post(
        "/api/v1/resumes/",
        files={"file": (filename, payload, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=_csrf(client),
    )


def test_resume_routes_require_auth(client, db):
    assert client.get("/api/v1/resumes/").status_code == 401
    assert client.post("/api/v1/resumes/", headers=_csrf(client)).status_code == 401


def test_resume_upload_list_rename_delete_and_ownership(client, db):
    owner = _signup_and_login("owner-resume@example.com")
    other = _signup_and_login("other-resume@example.com")

    created = _upload_resume(owner)
    assert created.status_code == 201
    body = created.json()
    resume_id = body["id"]
    assert body["original_filename"] == "resume.docx"
    assert body["file_type"] == "docx"
    assert body["processing_status"] in {"completed", "pending"}

    listed = owner.get("/api/v1/resumes/")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["id"] == resume_id

    fetched = owner.get(f"/api/v1/resumes/{resume_id}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == resume_id

    renamed = owner.patch(
        f"/api/v1/resumes/{resume_id}",
        params={"new_display_name": "My CV"},
        headers=_csrf(owner),
    )
    assert renamed.status_code == 200
    assert renamed.json()["display_name"] == "My CV"

    # Other user cannot read/rename/delete owner's resume
    assert other.get(f"/api/v1/resumes/{resume_id}").status_code == 404
    assert other.patch(
        f"/api/v1/resumes/{resume_id}",
        params={"new_display_name": "Hacked"},
        headers=_csrf(other),
    ).status_code == 404
    assert other.delete(f"/api/v1/resumes/{resume_id}", headers=_csrf(other)).status_code == 404

    deleted = owner.delete(f"/api/v1/resumes/{resume_id}", headers=_csrf(owner))
    assert deleted.status_code == 204
    assert owner.get(f"/api/v1/resumes/{resume_id}").status_code == 404


def test_resume_upload_validation_and_csrf(client, db):
    owner = _signup_and_login("validate-resume@example.com")

    # Missing CSRF
    no_csrf = owner.post(
        "/api/v1/resumes/",
        files={"file": ("resume.docx", _make_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert no_csrf.status_code == 403

    # Bad extension
    bad_ext = owner.post(
        "/api/v1/resumes/",
        files={"file": ("resume.txt", b"hello", "text/plain")},
        headers=_csrf(owner),
    )
    assert bad_ext.status_code in {400, 415, 422}

    # Empty file
    empty = owner.post(
        "/api/v1/resumes/",
        files={"file": ("resume.docx", b"", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=_csrf(owner),
    )
    assert empty.status_code in {400, 413, 415, 422}

    # Too large
    too_large = owner.post(
        "/api/v1/resumes/",
        files={"file": ("resume.docx", b"PK\x03\x04" + b"a" * (5 * 1024 * 1024 + 10), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=_csrf(owner),
    )
    assert too_large.status_code == 413


def test_resume_analysis_requires_owned_resume_and_csrf(client, db):
    owner = _signup_and_login("analysis-owner@example.com")
    other = _signup_and_login("analysis-other@example.com")

    created = _upload_resume(owner, filename="analysis.docx")
    assert created.status_code == 201
    resume_id = created.json()["id"]

    # CSRF required
    missing_csrf = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_text": "Need Python and SQL"},
    )
    assert missing_csrf.status_code == 403

    # Other user cannot analyze owner's resume
    other_attempt = other.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_text": "Need Python and SQL"},
        headers=_csrf(other),
    )
    assert other_attempt.status_code in {403, 404}

    # Owner can list (empty or created depending on service contract)
    listed = owner.get("/api/v1/resume-analyses/")
    assert listed.status_code == 200
    assert isinstance(listed.json(), list)


def test_resume_second_upload_replaces_existing_and_updates_content(client, db):
    owner = _signup_and_login("replace-resume@example.com")

    first = _upload_resume(owner, filename="first.docx", data=_make_docx_bytes("Jane Doe\nPython developer\nSkills: Python SQL"))
    assert first.status_code == 201
    first_body = first.json()
    first_id = first_body["id"]
    assert first_body["original_filename"] == "first.docx"
    assert "Python" in (first_body.get("extracted_text") or "")

    second = _upload_resume(owner, filename="second.docx", data=_make_docx_bytes("Jane Doe\nGo developer\nSkills: Go Docker"))
    assert second.status_code == 201
    second_body = second.json()

    # Same resume record is updated/replaced, not duplicated.
    assert second_body["id"] == first_id
    assert second_body["original_filename"] == "second.docx"
    assert "Go" in (second_body.get("extracted_text") or "")
    assert "Python" not in (second_body.get("extracted_text") or "")

    listed = owner.get("/api/v1/resumes/")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["id"] == first_id
    assert items[0]["original_filename"] == "second.docx"


def test_resume_upload_integrity_error_returns_409_not_nameerror(client, db, monkeypatch):
    owner = _signup_and_login("integrity-resume@example.com")

    from sqlalchemy.exc import IntegrityError
    import app.services.resume as resume_service

    def _boom(_text: str):
        raise IntegrityError("INSERT INTO resumes ...", {}, Exception("duplicate key"))

    monkeypatch.setattr(resume_service, "_extract_structured_data", _boom)

    resp = _upload_resume(owner, filename="dup.docx", data=_make_docx_bytes("Jane Doe\nPython SQL"))
    assert resp.status_code == 409
    assert resp.json()["detail"] == "A resume with this name already exists for your account."


import asyncio


def test_resume_extraction_works_inside_running_event_loop():
    """Regression: extraction must not use asyncio.run().

    The upload service is async (FastAPI event loop). Calling asyncio.run()
    from code executed in that context raises:
    RuntimeError: asyncio.run() cannot be called from a running event loop.
    """
    from app.services.resume import _extract_text

    data = _make_docx_bytes("Jane Doe\nPython developer\nSkills: Python SQL")

    async def _run():
        # Direct call simulates extraction invoked from an async context.
        return _extract_text(data, "docx")

    text = asyncio.run(_run())
    assert "Jane Doe" in text
    assert "Python" in text


def test_resume_structured_extraction_handles_section_headings_without_nameerror():
    """Regression: section-boundary checks must not reference undefined vars.

    Covers the reported NameError path (projects -> next heading) and the same
    malformed comprehension pattern in experience/certifications/achievements.
    """
    from app.services.resume import _extract_structured_data

    resume_text = "\n".join([
        "Jane Doe",
        "jane@example.com",
        "Professional Summary",
        "Backend engineer.",
        "Skills",
        "Python, SQL",
        "Projects",
        "Built API",
        "Experience",
        "Developer at Acme",
        "Certifications",
        "AWS CCP",
        "Achievements",
        "Won hackathon",
        "Interests",
        "Reading",
    ])

    # Before fix: NameError: name 'k' is not defined when projects section hit a next heading.
    data = _extract_structured_data(resume_text)

    assert isinstance(data, dict)
    # Basic extraction still works.
    assert data["full_name"] == "Jane Doe"
    assert data["email"] == "jane@example.com"
    # Section headings were processed without NameError (parser may be heuristic/quirky).
    for key in (
        "professional_summary",
        "skills",
        "projects",
        "work_experience",
        "certifications",
        "achievements",
    ):
        assert key in data
    assert data["professional_summary"] is not None
    assert "Backend engineer." in data["professional_summary"]
    assert isinstance(data["skills"], list)
    assert any("python" in s.lower() for s in data["skills"])
    # Normal non-heading text did not crash parsing.
    assert "Interests" not in "".join(data.get("projects") or []).lower()


def _get_user_id(db, email: str):
    from app.models.user import User
    from sqlalchemy import select
    from sqlalchemy.orm import Session

    with Session(db) as session:
        return session.scalar(select(User.id).where(User.email == email))


def _create_job_description(db, *, user_id, title="Backend Engineer", company="Acme", raw_text="Looking for Python SQL FastAPI developer with Docker experience.", extracted_skills=None):
    from app.models.job_description import JobDescription
    from sqlalchemy.orm import Session

    with Session(db) as session:
        jd = JobDescription(
            user_id=user_id,
            title=title,
            company=company,
            raw_text=raw_text,
            extracted_skills=extracted_skills or ["python", "sql", "fastapi", "docker"],
        )
        session.add(jd)
        session.commit()
        session.refresh(jd)
        return jd


def test_resume_analysis_create_list_get_with_job_description(client, db):
    owner = _signup_and_login("analysis-happy@example.com")
    upload = _upload_resume(owner, filename="analysis-happy.docx", data=_make_docx_bytes("Jane Doe\njane@example.com\nSkills\nPython SQL FastAPI\nExperience\nBuilt APIs"))
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    owner_id = _get_user_id(db, "analysis-happy@example.com")
    jd = _create_job_description(db, user_id=owner_id)

    created = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_id": str(jd.id), "title": "Backend Match"},
        headers=_csrf(owner),
    )
    assert created.status_code == 201
    body = created.json()
    analysis_id = body["id"]
    assert body["user_id"] == str(owner_id)
    assert body["resume_id"] == resume_id
    assert body["job_description_id"] == str(jd.id)
    assert body["title"] == "Backend Match"
    assert isinstance(body["compatibility_score"], (int, float))
    assert 0 <= body["compatibility_score"] <= 100
    assert isinstance(body["score_breakdown"], dict)
    assert isinstance(body["skill_matches"], dict)
    assert isinstance(body["keyword_analysis"], dict)
    assert isinstance(body["resume_strengths"], list)
    assert isinstance(body["improvement_recommendations"], list)
    assert isinstance(body["analysis_metadata"], dict)
    # datetime serialization
    from datetime import datetime
    datetime.fromisoformat(body["created_at"].replace("Z", "+00:00"))
    datetime.fromisoformat(body["updated_at"].replace("Z", "+00:00"))

    listed = owner.get("/api/v1/resume-analyses/")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["id"] == analysis_id

    fetched = owner.get(f"/api/v1/resume-analyses/{analysis_id}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == analysis_id
    assert fetched.json()["resume_id"] == resume_id


def test_resume_analysis_resume_only_without_job_description(client, db):
    owner = _signup_and_login("analysis-resume-only@example.com")
    upload = _upload_resume(owner, filename="resume-only.docx", data=_make_docx_bytes("Jane Doe\nProfessional Summary\nBackend engineer\nSkills\nPython SQL\nExperience\nBuilt APIs"))
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    created = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id},
        headers=_csrf(owner),
    )
    assert created.status_code == 201
    body = created.json()
    assert body["resume_id"] == resume_id
    assert body["job_description_id"] is None
    assert body["title"] == "Resume Analysis"
    assert isinstance(body["compatibility_score"], (int, float))
    assert isinstance(body["resume_strengths"], list)
    assert isinstance(body["improvement_recommendations"], list)
    assert isinstance(body["skill_matches"], dict)


def test_resume_analysis_invalid_resume_and_ownership(client, db):
    owner = _signup_and_login("analysis-owner2@example.com")
    other = _signup_and_login("analysis-other2@example.com")
    upload = _upload_resume(owner, filename="owner.docx")
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    # missing resume
    missing = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": "00000000-0000-0000-0000-000000000000"},
        headers=_csrf(owner),
    )
    assert missing.status_code == 404

    # other user cannot analyze owner's resume
    forbidden = other.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id},
        headers=_csrf(other),
    )
    assert forbidden.status_code == 404


def test_resume_analysis_job_description_ownership_and_invalid_id(client, db):
    owner = _signup_and_login("analysis-jd-owner@example.com")
    other = _signup_and_login("analysis-jd-other@example.com")
    upload = _upload_resume(owner, filename="owner-jd.docx")
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    other_id = _get_user_id(db, "analysis-jd-other@example.com")
    other_jd = _create_job_description(db, user_id=other_id, title="Other JD")

    # cannot use another user's JD
    forbidden = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_id": str(other_jd.id)},
        headers=_csrf(owner),
    )
    assert forbidden.status_code == 404

    # invalid/nonexistent JD id
    missing = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_id": "00000000-0000-0000-0000-000000000000"},
        headers=_csrf(owner),
    )
    assert missing.status_code == 404


def test_resume_analysis_get_requires_ownership(client, db):
    owner = _signup_and_login("analysis-get-owner@example.com")
    other = _signup_and_login("analysis-get-other@example.com")
    upload = _upload_resume(owner, filename="get-owner.docx")
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    created = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id},
        headers=_csrf(owner),
    )
    assert created.status_code == 201
    analysis_id = created.json()["id"]

    assert other.get(f"/api/v1/resume-analyses/{analysis_id}").status_code == 404
    assert owner.get(f"/api/v1/resume-analyses/{analysis_id}").status_code == 200

def _content_disposition_parts(value: str) -> dict[str, str]:
    parts = [p.strip() for p in value.split(";") if p.strip()]
    out: dict[str, str] = {}
    if parts:
        out["type"] = parts[0].lower()
    for part in parts[1:]:
        if "=" in part:
            k, v = part.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


def test_resume_download_content_disposition_and_ownership(client, db):
    owner = _signup_and_login("download-owner@example.com")
    other = _signup_and_login("download-other@example.com")
    payload = _make_docx_bytes("Jane Doe\nPython SQL")
    upload = _upload_resume(owner, filename="My Resume (Final).docx", data=payload)
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    resp = owner.get(f"/api/v1/resumes/{resume_id}/download")
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/vnd.openxmlformats-officedocument")
    cd = resp.headers.get("content-disposition", "")
    parts = _content_disposition_parts(cd)
    assert parts.get("type") == "attachment"
    # parentheses are sanitized out by the safe-char allowlist; spaces and extension are preserved
    assert parts.get("filename") == '"My Resume Final.docx"'
    assert "filename*=UTF-8''My%20Resume%20Final.docx" in cd
    assert not cd.startswith('attachment; filename="*')
    assert resp.content == payload

    # ownership protection remains intact
    assert other.get(f"/api/v1/resumes/{resume_id}/download").status_code == 404


def test_resume_download_sanitizes_unsafe_filename_characters(client, db):
    owner = _signup_and_login("download-sanitize@example.com")
    payload = _make_docx_bytes("Sanitize")
    upload = _upload_resume(owner, filename='bad"\\name;<>.docx', data=payload)
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    resp = owner.get(f"/api/v1/resumes/{resume_id}/download")
    assert resp.status_code == 200
    cd = resp.headers.get("content-disposition", "")
    parts = _content_disposition_parts(cd)
    filename = parts.get("filename", "")
    assert filename.startswith('"') and filename.endswith('"')
    assert "*" not in filename
    assert '"' not in filename[1:-1]
    assert "\\" not in filename
    assert ";" not in filename[1:-1]
    assert filename.lower().endswith('.docx"')


_REWRITE_RESUME_TEXT = "\n".join([
    "Jane Doe",
    "jane@example.com",
    "Professional Summary",
    "Backend engineer.",
    "Skills",
    "Python, SQL",
    "Projects",
    "Built API",
    "Experience",
    "Developer at Acme",
    "Certifications",
    "AWS CCP",
    "Achievements",
    "Won hackathon",
    "Interests",
    "Reading",
])


def test_resume_rewrite_flow_auth_csrf_validation_history_and_ownership(client, db):
    owner = _signup_and_login("rewrite-owner@example.com")
    other = _signup_and_login("rewrite-other@example.com")
    upload = _upload_resume(owner, filename="rewrite.docx", data=_make_docx_bytes(_REWRITE_RESUME_TEXT))
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    # Auth and CSRF protection.
    assert client.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
        headers=_csrf(client),
    ).status_code == 401
    assert owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
    ).status_code == 403

    # Section validation happens before persistence (422, not a DB 500).
    bad_section = owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "not_a_supported_section"},
        headers=_csrf(owner),
    )
    assert bad_section.status_code == 422

    # Missing or unowned resume returns 404.
    missing = owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": "00000000-0000-0000-0000-000000000000", "section": "professional_summary"},
        headers=_csrf(owner),
    )
    assert missing.status_code == 404
    foreign_resume = other.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
        headers=_csrf(other),
    )
    assert foreign_resume.status_code == 404

    # Generic rewrite works without a job description or analysis.
    created = owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "professional_summary"},
        headers=_csrf(owner),
    )
    assert created.status_code == 201, created.text
    body = created.json()
    rewrite_id = body["id"]
    assert body["resume_id"] == resume_id
    assert body["section"] == "professional_summary"
    assert body["job_description_id"] is None
    assert body["job_title"] is None
    assert body["compatibility_score"] is None
    assert "Backend engineer" in body["original_content"]
    assert body["rewritten_content"].strip()
    assert isinstance(body["generation_metadata"], dict)
    assert body["generation_metadata"]["generated_deterministically"] is True
    assert body["generation_metadata"]["analysis_id"] is None

    listed = owner.get("/api/v1/resume-rewrites/")
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [rewrite_id]

    fetched = owner.get(f"/api/v1/resume-rewrites/{rewrite_id}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == rewrite_id
    assert fetched.json()["generation_metadata"]["section"] == "professional_summary"

    # Ownership and CSRF on read/delete.
    assert other.get(f"/api/v1/resume-rewrites/{rewrite_id}").status_code == 404
    assert other.delete(f"/api/v1/resume-rewrites/{rewrite_id}", headers=_csrf(other)).status_code == 404
    assert owner.delete(f"/api/v1/resume-rewrites/{rewrite_id}").status_code == 403
    deleted = owner.delete(f"/api/v1/resume-rewrites/{rewrite_id}", headers=_csrf(owner))
    assert deleted.status_code == 204
    assert owner.get(f"/api/v1/resume-rewrites/{rewrite_id}").status_code == 404


def test_resume_rewrite_supports_all_canonical_sections(client, db):
    owner = _signup_and_login("rewrite-sections@example.com")
    upload = _upload_resume(owner, filename="sections.docx", data=_make_docx_bytes(_REWRITE_RESUME_TEXT))
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    for section in (
        "professional_summary",
        "work_experience",
        "project_descriptions",
        "skills",
        "achievements",
        "certifications_education",
    ):
        created = owner.post(
            "/api/v1/resume-rewrites/",
            json={"resume_id": resume_id, "section": section},
            headers=_csrf(owner),
        )
        assert created.status_code == 201, f"{section}: {created.text}"
        body = created.json()
        assert body["section"] == section
        assert body["original_content"].strip()
        assert body["rewritten_content"].strip()


def test_resume_rewrite_uses_owned_analysis_and_job_description_context(client, db):
    owner = _signup_and_login("rewrite-context@example.com")
    other = _signup_and_login("rewrite-context-other@example.com")
    upload = _upload_resume(owner, filename="context.docx", data=_make_docx_bytes(_REWRITE_RESUME_TEXT))
    assert upload.status_code == 201
    resume_id = upload.json()["id"]

    owner_id = _get_user_id(db, "rewrite-context@example.com")
    jd = _create_job_description(db, user_id=owner_id)
    analysis = owner.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": resume_id, "job_description_id": str(jd.id), "title": "Backend Match"},
        headers=_csrf(owner),
    )
    assert analysis.status_code == 201, analysis.text
    analysis_body = analysis.json()
    analysis_id = analysis_body["id"]

    created = owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "skills", "analysis_id": analysis_id},
        headers=_csrf(owner),
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["job_description_id"] == str(jd.id)
    assert body["job_title"] == "Backend Engineer"
    assert abs(body["compatibility_score"] - analysis_body["compatibility_score"]) < 1e-6
    assert body["generation_metadata"]["analysis_id"] == analysis_id
    assert body["original_content"].strip()

    explicit_jd = owner.post(
        "/api/v1/resume-rewrites/",
        json={
            "resume_id": resume_id,
            "section": "work_experience",
            "job_description_id": str(jd.id),
        },
        headers=_csrf(owner),
    )
    assert explicit_jd.status_code == 201, explicit_jd.text
    assert explicit_jd.json()["job_title"] == "Backend Engineer"
    assert explicit_jd.json()["job_description_id"] == str(jd.id)

    # Unowned job description / analysis IDs are rejected with 404.
    other_id = _get_user_id(db, "rewrite-context-other@example.com")
    other_jd = _create_job_description(db, user_id=other_id, title="Other Job")
    forbidden_jd = owner.post(
        "/api/v1/resume-rewrites/",
        json={
            "resume_id": resume_id,
            "section": "skills",
            "job_description_id": str(other_jd.id),
        },
        headers=_csrf(owner),
    )
    assert forbidden_jd.status_code == 404

    other_resume = _upload_resume(other, filename="other-context.docx")
    assert other_resume.status_code == 201
    other_analysis = other.post(
        "/api/v1/resume-analyses/",
        json={"resume_id": other_resume.json()["id"]},
        headers=_csrf(other),
    )
    assert other_analysis.status_code == 201
    stolen_analysis = owner.post(
        "/api/v1/resume-rewrites/",
        json={"resume_id": resume_id, "section": "skills", "analysis_id": other_analysis.json()["id"]},
        headers=_csrf(owner),
    )
    assert stolen_analysis.status_code == 404
