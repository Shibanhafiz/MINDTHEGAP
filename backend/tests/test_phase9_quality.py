import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import create_app
from app.models import (
    AssessmentQuestion,
    Base,
    GithubRepository,
    RepositoryAnalysis,
    RepositoryTechnology,
    Skill,
    User,
)
from app.services.assessments import _difficulty_counts_by_skill
from app.services.github.repository_service import list_repositories

DIFFICULTIES = ("beginner", "intermediate", "advanced")


def _session():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    session = factory()
    session._engine = engine  # keep engine alive
    return session


def _mk_skill(session, name, normalized):
    skill = Skill(name=name, normalized_name=normalized, category="Programming Languages")
    session.add(skill)
    session.flush()
    return skill


def _q(skill_id, difficulty, text, *, active=True):
    return AssessmentQuestion(
        skill_id=skill_id,
        question_text=text,
        difficulty=difficulty,
        explanation="An explanation.",
        is_active=active,
    )


def test_difficulty_counts_by_skill_grouped_query():
    session = _session()
    s1 = _mk_skill(session, "Python", "python")
    s2 = _mk_skill(session, "SQL", "sql")
    session.add_all(
        [
            _q(s1.id, "beginner", "Q1a"),
            _q(s1.id, "beginner", "Q1b"),
            _q(s1.id, "beginner", "Q1c", active=False),
            _q(s1.id, "intermediate", "Q1d"),
            _q(s1.id, "advanced", "Q1e"),
            _q(s2.id, "beginner", "Q2a"),
        ]
    )
    session.commit()

    counts = _difficulty_counts_by_skill(session, [s1.id, s2.id])

    assert counts[s1.id] == {"beginner": 2, "intermediate": 1, "advanced": 1}
    assert counts[s2.id] == {"beginner": 1, "intermediate": 0, "advanced": 0}
    assert _difficulty_counts_by_skill(session, []) == {}
    assert _difficulty_counts_by_skill(session, [uuid.uuid4()]) == {}


def test_difficulty_counts_by_skill_issues_one_query():
    session = _session()
    s1 = _mk_skill(session, "Python", "python")
    session.add(_q(s1.id, "beginner", "Q1"))
    session.commit()

    statements = []
    event.listen(
        session.bind,
        "before_cursor_execute",
        lambda conn, cursor, stmt, params, ctx, many: statements.append(stmt),
    )
    _difficulty_counts_by_skill(session, [s1.id])

    selects = [s for s in statements if s.lstrip().upper().startswith("SELECT")]
    assert len(selects) == 1


def _mk_repo(session, user_id, n, *, updated_at=None):
    repo = GithubRepository(
        user_id=user_id,
        github_owner="owner",
        repository_name=f"repo{n}",
        repository_url=f"https://github.com/owner/repo{n}",
        github_repository_id=n,
        default_branch="main",
        description=None,
        primary_language="Python",
        stars_count=n,
        forks_count=n,
        open_issues_count=n,
        repository_size=n,
        visibility="public",
    )
    if updated_at is not None:
        repo.updated_at = updated_at
    session.add(repo)
    session.flush()
    return repo


def test_list_repositories_batch_query_and_latest_analysis():
    session = _session()
    user = User(full_name="T", email="t@example.test", password_hash="x")
    session.add(user)
    session.flush()
    uid = user.id

    repos = [_mk_repo(session, uid, n) for n in range(1, 4)]
    base = datetime.now(timezone.utc).replace(microsecond=0)
    for repo in repos:
        older = RepositoryAnalysis(
            repository_id=repo.id,
            status="failed",
            error_code="X",
            analyzed_at=base - timedelta(minutes=5),
        )
        newer = RepositoryAnalysis(
            repository_id=repo.id,
            status="completed",
            analyzed_at=base,
        )
        session.add_all([older, newer])
    session.flush()
    newest_analysis_id = session.scalar(
        select(RepositoryAnalysis.id).where(RepositoryAnalysis.repository_id == repos[0].id).order_by(RepositoryAnalysis.analyzed_at.desc()).limit(1)
    )
    session.add(RepositoryTechnology(
        analysis_id=newest_analysis_id,
        technology_name="Python",
        detection_source="manifest",
        confidence_level="strong",
    ))
    session.commit()

    statements = []
    event.listen(
        session.bind,
        "before_cursor_execute",
        lambda conn, cursor, stmt, params, ctx, many: statements.append(stmt),
    )
    results = list_repositories(session, uid)
    selects = [s for s in statements if s.lstrip().upper().startswith("SELECT")]

    assert len(results) == 3
    # 1 repo query + 1 latest-analysis query + 1 technology-count query, independent of row count.
    assert len(selects) == 3
    by_name = {r.repository_name: r for r in results}
    assert by_name["repo1"].analysis_status == "completed"
    assert by_name["repo1"].detected_technologies_count == 1
    assert by_name["repo2"].detected_technologies_count == 0
    assert by_name["repo1"].last_analyzed_at is not None
    # Field coverage
    for field in (
        "id", "github_owner", "repository_name", "repository_url", "description",
        "primary_language", "stars_count", "forks_count", "open_issues_count",
        "repository_size", "default_branch", "visibility", "last_analyzed_at",
        "analysis_status", "detected_technologies_count", "updated_at",
    ):
        assert hasattr(by_name["repo1"], field), field


def test_list_repositories_pagination_and_order():
    session = _session()
    user = User(full_name="T", email="t2@example.test", password_hash="x")
    session.add(user)
    session.flush()
    uid = user.id
    base = datetime.now(timezone.utc).replace(microsecond=0)
    # repo n has updated_at ascending with n; repo3 is newest.
    for n in range(1, 4):
        _mk_repo(session, uid, n, updated_at=base + timedelta(minutes=n))
    session.commit()

    ordered = list_repositories(session, uid, limit=3)
    names = [r.repository_name for r in ordered]
    assert names == ["repo3", "repo2", "repo1"]

    assert [r.repository_name for r in list_repositories(session, uid, limit=1)] == ["repo3"]
    assert [r.repository_name for r in list_repositories(session, uid, limit=1, offset=1)] == ["repo2"]
    assert [r.repository_name for r in list_repositories(session, uid, limit=1, offset=2)] == ["repo1"]
    assert list_repositories(session, uid, limit=1, offset=3) == []
    assert list_repositories(session, uid, limit=1, offset=999) == []
    assert len(list_repositories(session, uid, limit=2, offset=1)) == 2


def test_unhandled_exception_logging_has_context_but_no_secrets(caplog):
    app = create_app()

    @app.post("/boom-audit")
    def boom():
        raise RuntimeError("SECRET_TOKEN_ABC123 user@example.com")

    client = TestClient(app, raise_server_exceptions=False)
    resp = client.post("/boom-audit", json={"password": "hunter2"})

    assert resp.status_code == 500
    assert resp.json() == {"detail": "Internal server error"}

    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "Unhandled error on POST /boom-audit" in logged
    assert "RuntimeError" in logged
    assert "SECRET_TOKEN_ABC123" not in logged
    assert "user@example.com" not in logged
    assert "hunter2" not in logged
    assert resp.text.count("SECRET_TOKEN_ABC123") == 0


def test_request_size_limit_rejects_oversized_body(db):
    client = TestClient(create_app())
    big = "x" * (1_048_576 + 1024)
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Tester", "email": "a@example.com", "password": "Password1", "padding": big},
    )
    assert response.status_code == 413
    assert response.json() == {"detail": "Request body too large."}
    assert "x" * 100 not in response.text

    # A small request is not blocked by the size check (fails auth/CSRF instead).
    small = client.post("/api/v1/auth/register", json={})
    assert small.status_code in (403, 422)


def test_production_requires_database_and_strong_secrets():
    import pytest
    from app.core.config import (
        MIN_SECRET_LENGTH,
        Settings,
        validate_production_security,
    )
    from app.core.errors import ConfigurationError

    def make(**overrides):
        params = dict(
            environment="production",
            cookie_secure=True,
            cors_origins="https://app.example.com",
            database_url="postgresql://u:p@h/db",
            jwt_secret="j" * MIN_SECRET_LENGTH,
            csrf_secret="c" * MIN_SECRET_LENGTH,
        )
        params.update(overrides)
        return Settings(**params)

    validate_production_security(make())  # baseline passes

    with pytest.raises(ConfigurationError):
        validate_production_security(make(database_url=""))
    with pytest.raises(ConfigurationError):
        validate_production_security(make(jwt_secret=""))  # must be set
    sentinel = "SENTINEL-WEAK-SECRET-VALUE"
    with pytest.raises(ConfigurationError) as exc:
        validate_production_security(make(jwt_secret=sentinel))
    assert sentinel not in str(exc.value)
    with pytest.raises(ConfigurationError) as exc:
        validate_production_security(make(csrf_secret=sentinel))
    assert sentinel not in str(exc.value)
    with pytest.raises(ConfigurationError):
        validate_production_security(make(jwt_secret="x" * (MIN_SECRET_LENGTH - 1)))


def test_password_hashing_roundtrip_and_needs_rehash_documented():
    from app.services.passwords import hash_password, needs_rehash, verify_password

    hashed = hash_password("Password1")
    assert hashed != "Password1"
    assert hashed.startswith("$argon2id$")
    assert verify_password(hashed, "Password1") is True
    assert verify_password(hashed, "Password2") is False
    assert verify_password("not-a-valid-hash", "Password1") is False
    assert verify_password("not-a-valid-hash", "anything") is False
    assert needs_rehash(hashed) is False


def _auth_client(email):
    client = TestClient(create_app())
    csrf = {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}
    client.post("/api/v1/auth/register", json={"full_name": "Tester", "email": email, "password": "Password1"}, headers=csrf)
    client.post("/api/v1/auth/login", json={"email": email, "password": "Password1"}, headers=csrf)
    return client


def _csrf(client):
    return {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}


def test_admin_and_moderation_routes_require_admin(db):
    # Anonymous
    anon = TestClient(create_app())
    assert anon.get("/api/v1/admin/stats").status_code == 401
    assert anon.get("/api/v1/opportunities/admin").status_code == 401
    assert anon.get("/api/v1/reports/admin").status_code == 401

    # Authenticated non-admin
    user = _auth_client("nonadmin@example.test")
    assert user.get("/api/v1/admin/stats").status_code == 403
    assert user.get("/api/v1/admin/users").status_code == 403
    assert user.get("/api/v1/opportunities/admin").status_code == 403
    assert user.get("/api/v1/reports/admin").status_code == 403

    # Non-admin cannot create or moderate
    r_create = user.post(
        "/api/v1/opportunities",
        json={"title": "Internship", "company": "Example", "opportunity_type": "internship"},
        headers=_csrf(user),
    )
    assert r_create.status_code == 403

    import uuid
    r_mod = user.patch(
        f"/api/v1/reports/admin/{uuid.uuid4()}",
        json={"status": "resolved"},
        headers=_csrf(user),
    )
    assert r_mod.status_code == 403


def test_github_repositories_route_pagination_bounds(db):
    from app.database.connection import get_session

    email = "page-bounds@example.test"
    client = TestClient(create_app())
    csrf = {"X-CSRF-Token": client.get("/api/v1/auth/csrf").json()["csrf_token"]}
    client.post("/api/v1/auth/register", json={"full_name": "Tester", "email": email, "password": "Password1"}, headers=csrf)
    client.post("/api/v1/auth/login", json={"email": email, "password": "Password1"}, headers=csrf)

    session = get_session()
    user = session.scalar(select(User).where(User.email == email))
    _mk_repo(session, user.id, 9001)
    session.commit()
    session.close()

    ok = client.get("/api/v1/github/repositories?limit=1&offset=0")
    assert ok.status_code == 200
    assert len(ok.json()) == 1
    for bad in ("limit=0", "limit=101", "limit=-1", "offset=-1", "limit=abc"):
        r = client.get(f"/api/v1/github/repositories?{bad}")
        assert r.status_code == 422, bad
