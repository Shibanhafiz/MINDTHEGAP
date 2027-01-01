"""Regression tests for preview escaping and PDF/DOCX export robustness."""

import json

from app.services.resume_export import generate_docx, generate_pdf, generate_pdf_html
from test_resume_api import _csrf, _signup_and_login, _upload_resume


def _version_content(**overrides):
    data = {
        "personal_info": {
            "full_name": "AT&T <b>bold</b>",
            "email": 'jordan"<img src=x>@example.com',
            "phone": "555-0100 <tag>",
            "location": "Austin & Dallas",
            "linkedin_url": "https://example.com/a?x=1&y=2",
        },
        "summary": "Built C++ <T> services for AT&T <b>bold</b> <img src=x>",
        "experiences": [{
            "job_title": 'Developer <img src=x title="test">',
            "company": "AT&T Labs",
            "start_date": "2021",
            "end_date": "2024",
            "current": False,
            "description": "Resolved C++ & Python issues with 3 < 5 failures.",
        }],
        "educations": [{
            "degree": "BSc <Honors>",
            "field_of_study": "Computer Science & Engineering",
            "institution": "State University",
            "start_date": "2017",
            "end_date": "2021",
            "description": "Thesis on C++ <> parsers.",
        }],
        "projects": [{
            "name": "<img src=x> Inventory Dashboard",
            "technologies": "Python & Flask <2.0>",
            "description": 'Handled "quotes" & angle <brackets>.',
        }],
        "skills": [
            {"name": "C++", "category": "technical"},
            {"name": "AT&T API", "category": "technical"},
            {"name": "<img src=x>", "category": "other"},
        ],
        "accepted_rewrites": {
            "work_experience": {
                "rewritten_content": "Resolved AT&T <b>bold</b> & C++ <img src=x> defects.",
                "original_content": 'Fixed "bugs" & issues',
            },
        },
    }
    data.update(overrides)
    return json.dumps(data)


def _create_version(owner, resume_id, content=None):
    return owner.post(
        "/api/v1/resume-versions/",
        json={
            "resume_id": resume_id,
            "name": "Security Fixture",
            "content": content or _version_content(),
            "template": "professional",
            "version_number": 1,
            "is_default": False,
        },
        headers=_csrf(owner),
    )


def test_preview_escapes_all_user_fields_while_keeping_template_markup(client, db):
    owner = _signup_and_login("preview-sec@example.com")
    resume_id = _upload_resume(owner).json()["id"]
    created = _create_version(owner, resume_id)
    assert created.status_code == 201

    resp = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern")
    assert resp.status_code == 200
    html = resp.json()["html"]

    assert "<img" not in html
    assert "<b>bold</b>" not in html
    assert "AT&amp;T" in html
    assert "&lt;b&gt;bold&lt;/b&gt;" in html
    assert "&lt;img src=x&gt;" in html
    assert "&lt;img src=x title=&quot;test&quot;&gt;" in html
    assert "C++ &amp; Python" in html
    assert "&lt;3 &lt; 5" not in html  # '3 < 5' is escaped as '3 &lt; 5'
    assert "3 &lt; 5" in html
    # Static template structure remains intact.
    assert "<h1 " in html and "<h2 " in html and "<strong>" in html


def test_pdf_and_docx_handle_special_characters_and_unbalanced_markup(client, db):
    owner = _signup_and_login("export-robust@example.com")
    resume_id = _upload_resume(owner).json()["id"]

    cases = [
        ("ampersand", "AT&T"),
        ("cpp", "C++"),
        ("angle_brackets", "C++ <T> templates and 3 < 5"),
        ("unbalanced_markup", "AT&T <b>bold"),
        ("markup_like_tag", '<img src=x title="test">'),
        ("quotes", 'He said "hello" & <goodbye>'),
        ("long_description", "Detailed backend work with Python & SQL. " * 40),
    ]
    for label, text in cases:
        content = _version_content(summary=text)
        created = _create_version(owner, resume_id, content)
        assert created.status_code == 201, label

        pdf = owner.post(
            "/api/v1/resume-export/export/pdf",
            json={"resume_id": resume_id, "template": "professional"},
            headers=_csrf(owner),
        )
        assert pdf.status_code == 200, f"{label}: {pdf.text}"
        assert pdf.headers["content-type"].startswith("application/pdf")
        assert pdf.content.startswith(b"%PDF")

        docx = owner.post(
            "/api/v1/resume-export/export/docx",
            json={"resume_id": resume_id, "template": "professional"},
            headers=_csrf(owner),
        )
        assert docx.status_code == 200, label
        assert "officedocument.wordprocessingml.document" in docx.headers["content-type"]
        assert docx.content[:2] == b"PK"

        preview = owner.get(f"/api/v1/resume-preview?resume_id={resume_id}&template=modern")
        assert preview.status_code == 200, label
        assert "<img" not in preview.json()["html"]


def test_service_functions_escape_markup_and_preserve_docx_text():
    data = json.loads(_version_content())
    html = generate_pdf_html(data)["html"]
    assert "&lt;b&gt;bold&lt;/b&gt;" in html
    assert "<img" not in html

    pdf = generate_pdf(data)
    assert pdf.getvalue().startswith(b"%PDF")

    docx = generate_docx(data)
    assert docx.getvalue()[:2] == b"PK"
