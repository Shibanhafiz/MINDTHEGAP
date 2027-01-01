"""Boundary tests for the resume-specific upload size exception."""

import zipfile
from io import BytesIO

from test_resume_api import _csrf, _make_docx_bytes, _signup_and_login, _upload_resume


def _make_large_docx_bytes(payload_size: int, text: str = "Jordan Lee\nBackend engineer\nPython SQL") -> bytes:
    """Build a valid DOCX whose compressed size is close to payload_size.

    A stored (uncompressed) media entry keeps the file incompressible so multipart
    request bodies actually cross the 1 MiB / 5 MiB boundaries under test.
    """
    buf = BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as target:
        with zipfile.ZipFile(BytesIO(_make_docx_bytes(text))) as source:
            for item in source.infolist():
                target.writestr(item, source.read(item.filename))
        payload = bytes((i * 131 + 17) % 256 for i in range(payload_size))
        target.writestr("word/media/payload.bin", payload, compress_type=zipfile.ZIP_STORED)
    return buf.getvalue()


def test_small_valid_upload_succeeds(client, db):
    owner = _signup_and_login("upload-small@example.com")
    resp = _upload_resume(owner, data=_make_docx_bytes("Small resume\nPython SQL"))
    assert resp.status_code == 201
    assert resp.json()["file_size"] < 1024 * 1024


def test_upload_below_1_mib_succeeds(client, db):
    owner = _signup_and_login("upload-under-1mib@example.com")
    data = _make_large_docx_bytes(900 * 1024)
    assert len(data) < 1024 * 1024
    resp = _upload_resume(owner, filename="under1mib.docx", data=data)
    assert resp.status_code == 201, resp.text
    assert resp.json()["file_size"] == len(data)


def test_upload_between_1_and_5_mib_succeeds(client, db):
    owner = _signup_and_login("upload-2mib@example.com")
    data = _make_large_docx_bytes(2 * 1024 * 1024)
    assert 1024 * 1024 < len(data) < 5 * 1024 * 1024
    resp = _upload_resume(owner, filename="two-mib.docx", data=data)
    assert resp.status_code == 201, resp.text
    assert resp.json()["file_size"] == len(data)
    assert resp.json()["processing_status"] == "completed"


def test_upload_above_5_mib_is_rejected(client, db):
    owner = _signup_and_login("upload-over-5mib@example.com")
    data = _make_large_docx_bytes(5 * 1024 * 1024 + 1024)
    assert len(data) > 5 * 1024 * 1024
    resp = _upload_resume(owner, filename="over5mib.docx", data=data)
    assert resp.status_code == 413
    assert "File too large" in resp.json()["detail"]


def test_global_limit_still_applies_to_non_resume_endpoints(client, db):
    owner = _signup_and_login("upload-global@example.com")
    oversized = b'{"resume_id":"00000000-0000-0000-0000-000000000000","section":"skills","padding":"'
    oversized += b"x" * (1024 * 1024 + 512) + b'"}'
    resp = owner.post(
        "/api/v1/resume-rewrites/",
        content=oversized,
        headers={**_csrf(owner), "Content-Type": "application/json"},
    )
    assert resp.status_code == 413
    assert resp.json()["detail"] == "Request body too large."

    # Even the upload endpoint keeps a multipart-overhead ceiling (6 MiB).
    huge = _make_large_docx_bytes(7 * 1024 * 1024)
    resp = _upload_resume(owner, filename="huge.docx", data=huge)
    assert resp.status_code == 413
    assert resp.json()["detail"] == "Request body too large."


def test_invalid_file_types_still_rejected(client, db):
    owner = _signup_and_login("upload-types@example.com")
    txt = owner.post(
        "/api/v1/resumes/",
        files={"file": ("notes.txt", b"Not a resume", "text/plain")},
        headers=_csrf(owner),
    )
    assert txt.status_code == 415

    spoofed = owner.post(
        "/api/v1/resumes/",
        files={"file": ("spoofed.docx", b"PK\x03\x04not-a-zip-container", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=_csrf(owner),
    )
    assert spoofed.status_code in (400, 415)

    large_txt = owner.post(
        "/api/v1/resumes/",
        files={"file": ("notes.txt", b"a" * (1024 * 1024 + 10), "text/plain")},
        headers=_csrf(owner),
    )
    assert large_txt.status_code == 415
