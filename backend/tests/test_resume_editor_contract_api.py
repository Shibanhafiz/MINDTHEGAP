import json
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


def _upload_resume(client: TestClient, *, filename: str = "resume.docx"):
    return client.post(
        "/api/v1/resumes/",
        files={"file": (filename, _make_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=_csrf(client),
    )


def _version_payload(resume_id: str, *, name="v1", version_number=1, template="professional", is_default=False):
    return {
        "resume_id": resume_id,
        "name": name,
        "description": "desc",
        "content": '{"personal_info":{"full_name":"Jane Doe"},"summary":"Summary","experiences":[],"educations":[],"projects":[],"skills":[{"name":"Python","category":"technical"}]}',
        "template": template,
        "version_number": version_number,
        "is_default": is_default,
    }


def test_resume_version_crud_and_resume_filtering(client, db):
    owner = _signup_and_login("ver-owner@example.com")
    other = _signup_and_login("ver-other@example.com")

    r1 = _upload_resume(owner).json()["id"]
    r2 = _upload_resume(owner).json()["id"]  # upload replaces, but keep test realistic by creating second user resume? actually upload replaces
    # create a second resume by inserting via API after deleting? easier: use one resume and verify filter/ownership.
    # Re-fetch current resume list
    resumes = owner.get("/api/v1/resumes/").json()
    assert len(resumes) == 1
    resume_id = resumes[0]["id"]

    create = owner.post("/api/v1/resume-versions/", json=_version_payload(resume_id, name="Version A", version_number=1), headers=_csrf(owner))
    assert create.status_code == 201
    v1 = create.json()
    assert v1["resume_id"] == resume_id
    assert v1["name"] == "Version A"
    assert v1["version_number"] == 1

    create2 = owner.post("/api/v1/resume-versions/", json=_version_payload(resume_id, name="Version B", version_number=2), headers=_csrf(owner))
    assert create2.status_code == 201
    v2 = create2.json()

    listed = owner.get(f"/api/v1/resume-versions/?resume_id={resume_id}")
    assert listed.status_code == 200
    items = listed.json()
    assert [v["id"] for v in items] == [v2["id"], v1["id"]]

    fetched = owner.get(f"/api/v1/resume-versions/{v1['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == v1["id"]

    # ownership/filter checks
    assert other.get(f"/api/v1/resume-versions/?resume_id={resume_id}").status_code == 404
    assert other.get(f"/api/v1/resume-versions/{v1['id']}").status_code == 404
    assert other.delete(f"/api/v1/resume-versions/{v1['id']}", headers=_csrf(other)).status_code == 404

    bad = owner.get("/api/v1/resume-versions/?resume_id=not-a-uuid")
    assert bad.status_code == 400

    deleted = owner.delete(f"/api/v1/resume-versions/{v1['id']}", headers=_csrf(owner))
    assert deleted.status_code == 204
    assert owner.get(f"/api/v1/resume-versions/{v1['id']}").status_code == 404


def test_resume_preview_requires_ownership_and_returns_html(client, db):
    owner = _signup_and_login("preview-owner@example.com")
    other = _signup_and_login("preview-other@example.com")
    resume_id = _upload_resume(owner).json()["id"]
    # create a version so preview has content
    cv = owner.post("/api/v1/resume-versions/", json=_version_payload(resume_id, name="Preview V"), headers=_csrf(owner))
    assert cv.status_code == 201

    preview = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern")
    assert preview.status_code == 200
    body = preview.json()
    assert isinstance(body.get("html"), str)
    assert "Jane Doe" in body["html"]
    assert body["template"] == "modern"

    assert other.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern").status_code == 404
    assert owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=bad").status_code == 400
    assert owner.get("/api/v1/resume-preview?resume_id=not-a-uuid&template=modern").status_code == 400


def test_resume_export_pdf_docx_support_canonical_and_alias_contracts(client, db):
    owner = _signup_and_login("export-owner@example.com")
    other = _signup_and_login("export-other@example.com")
    resume_id = _upload_resume(owner).json()["id"]
    v = owner.post("/api/v1/resume-versions/", json=_version_payload(resume_id, name="Export V"), headers=_csrf(owner))
    assert v.status_code == 201

    # canonical query-param contract
    pdf = owner.post(f"/api/v1/resume-export/export/pdf?resume_id={resume_id}&template=professional", headers=_csrf(owner))
    assert pdf.status_code == 200
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert "attachment;" in pdf.headers.get("content-disposition", "")
    assert pdf.content.startswith(b"%PDF")

    docx = owner.post(f"/api/v1/resume-export/export/docx?resume_id={resume_id}&template=professional", headers=_csrf(owner))
    assert docx.status_code == 200
    assert "officedocument.wordprocessingml.document" in docx.headers["content-type"]
    assert docx.content[:2] == b"PK"

    # frontend alias + JSON body contract
    pdf_alias = owner.post("/api/v1/resume-export-pdf", json={"resume_id": resume_id, "template": "modern", "html": "<p>x</p>", "css": ""}, headers=_csrf(owner))
    assert pdf_alias.status_code == 200
    assert pdf_alias.headers["content-type"].startswith("application/pdf")
    assert pdf_alias.content.startswith(b"%PDF")

    docx_alias = owner.post("/api/v1/resume-export-docx", json={"resume_id": resume_id, "template": "modern", "html": "<p>x</p>", "css": ""}, headers=_csrf(owner))
    assert docx_alias.status_code == 200
    assert docx_alias.content[:2] == b"PK"

    # validation / ownership
    assert owner.post("/api/v1/resume-export-pdf", json={"resume_id": resume_id, "template": "nope"}, headers=_csrf(owner)).status_code == 400
    assert owner.post("/api/v1/resume-export-pdf", json={"template": "modern"}, headers=_csrf(owner)).status_code == 400
    assert other.post("/api/v1/resume-export-pdf", json={"resume_id": resume_id, "template": "modern"}, headers=_csrf(other)).status_code == 404
    assert owner.post("/api/v1/resume-export-pdf", json={"resume_id": "not-a-uuid", "template": "modern"}, headers=_csrf(owner)).status_code == 400

    # CSRF required
    assert owner.post("/api/v1/resume-export-pdf", json={"resume_id": resume_id, "template": "modern"}).status_code == 403

def test_resume_preview_and_export_can_target_selected_version(client, db):
    owner = _signup_and_login("version-select@example.com")
    other = _signup_and_login("version-select-other@example.com")
    resume_id = _upload_resume(owner).json()["id"]

    v1_payload = _version_payload(resume_id, name="V1", version_number=1)
    v1_payload["content"] = '{"personal_info":{"full_name":"Alice V1"},"summary":"First","experiences":[],"educations":[],"projects":[],"skills":[{"name":"Python","category":"technical"}]}'
    v2_payload = _version_payload(resume_id, name="V2", version_number=2)
    v2_payload["content"] = '{"personal_info":{"full_name":"Bob V2"},"summary":"Second","experiences":[],"educations":[],"projects":[],"skills":[{"name":"SQL","category":"technical"}]}'

    v1 = owner.post("/api/v1/resume-versions/", json=v1_payload, headers=_csrf(owner))
    assert v1.status_code == 201
    v1_id = v1.json()["id"]
    v2 = owner.post("/api/v1/resume-versions/", json=v2_payload, headers=_csrf(owner))
    assert v2.status_code == 201

    # Preview defaults to latest (v2) but can target selected v1
    latest = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern")
    assert latest.status_code == 200
    assert "Bob V2" in latest.json()["html"]
    selected = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern&version_id={v1_id}")
    assert selected.status_code == 200
    assert "Alice V1" in selected.json()["html"]
    assert "Bob V2" not in selected.json()["html"]

    # Export can target selected version
    pdf = owner.post(
        "/api/v1/resume-export/export/pdf",
        json={"resume_id": resume_id, "template": "professional", "version_id": v1_id},
        headers=_csrf(owner),
    )
    assert pdf.status_code == 200
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert pdf.content.startswith(b"%PDF")

    # Ownership / version-resume mismatch checks
    other_resume = _upload_resume(other).json()["id"]
    other_v = other.post("/api/v1/resume-versions/", json=_version_payload(other_resume, name="Other", version_number=1), headers=_csrf(other))
    assert other_v.status_code == 201
    other_v_id = other_v.json()["id"]
    assert owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern&version_id={other_v_id}").status_code == 404
    assert owner.post(
        "/api/v1/resume-export/export/pdf",
        json={"resume_id": resume_id, "template": "professional", "version_id": other_v_id},
        headers=_csrf(owner),
    ).status_code == 404

def test_preview_and_exports_include_accepted_rewrite_notes_and_version_detail_preserves_content(client, db):
    owner = _signup_and_login("rewrite-notes@example.com")
    resume_id = _upload_resume(owner).json()["id"]
    payload = _version_payload(resume_id, name="Rewrite V", version_number=1)
    payload["content"] = json.dumps({
        "personal_info": {"full_name": "Jane Doe"},
        "summary": "Mapped summary",
        "experiences": [],
        "educations": [],
        "projects": [],
        "skills": [{"name": "Python", "category": "technical"}],
        "accepted_rewrites": {
            "professional_summary": {"rewritten_content": "Mapped summary", "original_content": "Old"},
            "work_experience": {"rewritten_content": "Improved work experience text", "original_content": "Old work"},
            "skills": {"rewritten_content": "Improved skills text", "original_content": "Old skills"},
        },
    })
    created = owner.post("/api/v1/resume-versions/", json=payload, headers=_csrf(owner))
    assert created.status_code == 201
    vid = created.json()["id"]

    # Version detail preserves structured content
    detail = owner.get(f"/api/v1/resume-versions/{vid}")
    assert detail.status_code == 200
    content = json.loads(detail.json()["content"])
    assert content["summary"] == "Mapped summary"
    assert content["accepted_rewrites"]["work_experience"]["rewritten_content"] == "Improved work experience text"
    assert content["accepted_rewrites"]["skills"]["rewritten_content"] == "Improved skills text"

    # Preview renders selected version and includes unmapped accepted rewrite notes
    preview = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern&version_id={vid}")
    assert preview.status_code == 200
    html = preview.json()["html"]
    assert "Mapped summary" in html
    assert "Improved work experience text" in html
    assert "Improved skills text" in html
    assert "Accepted Rewrite Suggestions" in html

    # Export endpoints still work for selected version
    pdf = owner.post("/api/v1/resume-export/export/pdf", json={"resume_id": resume_id, "template": "professional", "version_id": vid}, headers=_csrf(owner))
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF")
    docx = owner.post("/api/v1/resume-export/export/docx", json={"resume_id": resume_id, "template": "professional", "version_id": vid}, headers=_csrf(owner))
    assert docx.status_code == 200
    assert docx.content[:2] == b"PK"
