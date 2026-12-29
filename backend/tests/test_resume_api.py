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
