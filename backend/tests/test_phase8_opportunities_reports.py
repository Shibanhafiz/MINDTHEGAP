from fastapi.testclient import TestClient

from app.database.connection import get_session
from app.main import create_app
from app.models import User, UserRole
from sqlalchemy import select


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def _client():
    return TestClient(create_app())


def _register(client, email, password="Password1"):
    r = client.post("/api/v1/auth/register", json={"full_name": "Tester", "email": email, "password": password}, headers=_csrf(client))
    assert r.status_code == 201


def _login(client, email, password="Password1"):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password}, headers=_csrf(client))
    assert r.status_code == 200


def _make_admin(email):
    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    role = session.scalar(select(UserRole).where(UserRole.user_id == user.id))
    role.role = "admin"
    session.commit()
    session.close()


def _opp_payload(**overrides):
    base = {
        "title": "Junior Backend Intern",
        "company": "Acme Labs",
        "description": "Demo listing for testing. Not a real opening.",
        "opportunity_type": "internship",
        "experience_level": "entry",
        "location": "Remote",
        "skills_required": ["Python", "SQL"],
        "preferred_skills": ["Docker"],
        "application_url": "https://example.com/apply",
        "application_deadline": None,
        "is_published": True,
        "is_active": True,
    }
    base.update(overrides)
    return base


def test_opportunity_admin_crud_and_public_browse(db):
    admin = _client(); _register(admin, "oadmin@example.test"); _make_admin("oadmin@example.test"); _login(admin, "oadmin@example.test")
    user = _client(); _register(user, "ouser@example.test"); _login(user, "ouser@example.test")

    # create requires admin
    no = user.post("/api/v1/opportunities", json=_opp_payload(), headers=_csrf(user))
    assert no.status_code == 403

    created = admin.post("/api/v1/opportunities", json=_opp_payload(), headers=_csrf(admin))
    assert created.status_code == 201
    oid = created.json()["id"]

    # public browse sees published
    listing = user.get("/api/v1/opportunities")
    assert listing.status_code == 200
    assert any(o["id"] == oid for o in listing.json()["items"])

    # filter/search
    filtered = user.get("/api/v1/opportunities?q=python&opportunity_type=internship&location=remote")
    assert filtered.status_code == 200
    assert any(o["id"] == oid for o in filtered.json()["items"])
    none = user.get("/api/v1/opportunities?q=nonexistent-skill-xyz")
    assert none.status_code == 200
    assert all(o["id"] != oid for o in none.json()["items"])

    # detail
    detail = user.get(f"/api/v1/opportunities/{oid}")
    assert detail.status_code == 200
    assert detail.json()["title"] == "Junior Backend Intern"

    # update/publish toggle
    updated = admin.patch(f"/api/v1/opportunities/{oid}", json={"is_published": False, "title": "Junior Backend Intern (Updated)"}, headers=_csrf(admin))
    assert updated.status_code == 200
    assert updated.json()["is_published"] is False

    # unpublished not visible to public
    hidden = user.get(f"/api/v1/opportunities/{oid}")
    assert hidden.status_code == 404

    # admin can still see
    admin_detail = admin.get(f"/api/v1/opportunities/admin/{oid}")
    assert admin_detail.status_code == 200

    # delete
    deleted = admin.delete(f"/api/v1/opportunities/{oid}", headers=_csrf(admin))
    assert deleted.status_code == 204
    assert admin.get(f"/api/v1/opportunities/admin/{oid}").status_code == 404


def test_opportunity_validation_and_csrf(db):
    admin = _client(); _register(admin, "oadmin2@example.test"); _make_admin("oadmin2@example.test"); _login(admin, "oadmin2@example.test")
    # missing csrf
    r = admin.post("/api/v1/opportunities", json=_opp_payload())
    assert r.status_code == 403
    # bad url
    bad = admin.post("/api/v1/opportunities", json=_opp_payload(application_url="javascript:alert(1)"), headers=_csrf(admin))
    assert bad.status_code == 422
    # bad type
    bad2 = admin.post("/api/v1/opportunities", json=_opp_payload(opportunity_type="volunteer"), headers=_csrf(admin))
    assert bad2.status_code == 422


def test_reports_create_and_admin_resolution(db):
    admin = _client(); _register(admin, "radmin@example.test"); _make_admin("radmin@example.test"); _login(admin, "radmin@example.test")
    user = _client(); _register(user, "ruser@example.test"); _login(user, "ruser@example.test")

    # create opportunity to report
    opp = admin.post("/api/v1/opportunities", json=_opp_payload(), headers=_csrf(admin)).json()

    # user creates report
    report = user.post("/api/v1/reports", json={"target_type": "opportunity", "target_id": opp["id"], "reason": "Broken application link", "description": "The link returns 404."}, headers=_csrf(user))
    assert report.status_code == 201
    rid = report.json()["id"]
    assert report.json()["status"] == "open"

    # duplicate open report blocked
    dup = user.post("/api/v1/reports", json={"target_type": "opportunity", "target_id": opp["id"], "reason": "Broken application link", "description": "Still broken."}, headers=_csrf(user))
    assert dup.status_code == 400

    # non-admin cannot access admin report endpoints
    assert user.get("/api/v1/reports/admin").status_code == 403
    assert user.get(f"/api/v1/reports/admin/{rid}").status_code == 403

    # admin can list and resolve
    lst = admin.get("/api/v1/reports/admin")
    assert lst.status_code == 200
    assert any(r["id"] == rid for r in lst.json()["items"])

    resolved = admin.patch(f"/api/v1/reports/admin/{rid}", json={"status": "resolved", "resolution_note": "Link updated."}, headers=_csrf(admin))
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolution_note"] == "Link updated."

    # invalid target
    bad = user.post("/api/v1/reports", json={"target_type": "opportunity", "target_id": "00000000-0000-0000-0000-000000000000", "reason": "Broken application link", "description": "This target does not exist."}, headers=_csrf(user))
    assert bad.status_code == 400

    # auth required
    anon = _client()
    assert anon.post("/api/v1/reports", json={"target_type": "platform", "target_id": None, "reason": "Other", "description": "Something is off."}).status_code in (401, 403)



def test_report_submission_rate_limit_and_csrf(db):
    client = _client(); _register(client, "rateuser@example.test"); _login(client, "rateuser@example.test")
    payload = {"target_type": "platform", "target_id": None, "reason": "Other", "description": "Rate limit verification report."}
    assert client.post("/api/v1/reports", json=payload).status_code == 403
    statuses = []
    for i in range(11):
        item = {**payload, "reason": f"Rate limit check {i}"}
        statuses.append(client.post("/api/v1/reports", json=item, headers=_csrf(client)).status_code)
    assert statuses[:10] == [201] * 10
    assert statuses[10] == 429


def test_report_update_not_found_and_reopen_clears_resolution(db):
    admin = _client(); _register(admin, "radmin2@example.test"); _make_admin("radmin2@example.test"); _login(admin, "radmin2@example.test")
    user = _client(); _register(user, "ruser2@example.test"); _login(user, "ruser2@example.test")

    missing = admin.patch(
        "/api/v1/reports/00000000-0000-0000-0000-000000000000",
        json={"status": "resolved", "resolution_note": "x"},
        headers=_csrf(admin),
    )
    assert missing.status_code == 404

    opp = admin.post("/api/v1/opportunities", json=_opp_payload(), headers=_csrf(admin)).json()
    report = user.post(
        "/api/v1/reports",
        json={"target_type": "opportunity", "target_id": opp["id"], "reason": "Broken application link", "description": "The link returns 404."},
        headers=_csrf(user),
    ).json()
    rid = report["id"]

    resolved = admin.patch(f"/api/v1/reports/admin/{rid}", json={"status": "resolved", "resolution_note": "Fixed."}, headers=_csrf(admin))
    assert resolved.status_code == 200
    body = resolved.json()
    assert body["status"] == "resolved"
    assert body["resolved_by"] is not None
    assert body["resolved_at"] is not None

    reopened = admin.patch(f"/api/v1/reports/admin/{rid}", json={"status": "open", "resolution_note": None}, headers=_csrf(admin))
    assert reopened.status_code == 200
    body = reopened.json()
    assert body["status"] == "open"
    assert body["resolution_note"] is None
    assert body["resolved_by"] is None
    assert body["resolved_at"] is None
