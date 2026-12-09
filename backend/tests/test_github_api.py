import uuid

import httpx
from fastapi.testclient import TestClient

from app.database.connection import get_session
from app.main import create_app
from app.models import Skill, SkillCategory
from app.services.github import repository_service
from app.services.github.client import GitHubClient
from sqlalchemy import select


def _csrf(client):
    response = client.get("/api/v1/auth/csrf")
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _auth_client(email):
    client = TestClient(create_app())
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Tester", "email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password1"},
        headers=_csrf(client),
    )
    return client


def _seed_skills():
    session = get_session()
    categories = {
        "Programming Languages": None,
        "Web Development": None,
        "Development Tools": None,
        "Database Management": None,
        "Data Science": None,
    }
    for name in categories:
        row = session.scalar(select(SkillCategory).where(SkillCategory.name == name))
        if row is None:
            row = SkillCategory(name=name)
            session.add(row)
            session.flush()
        categories[name] = row.id
    for name, cat in [
        ("Python", "Programming Languages"),
        ("JavaScript", "Programming Languages"),
        ("TypeScript", "Programming Languages"),
        ("React", "Web Development"),
        ("Next.js", "Web Development"),
        ("FastAPI", "Web Development"),
        ("Docker", "Development Tools"),
        ("GitHub", "Development Tools"),
        ("PostgreSQL", "Database Management"),
        ("Scikit-learn", "Data Science"),
    ]:
        normalized = name.lower()
        if not session.scalar(select(Skill).where(Skill.normalized_name == normalized)):
            session.add(
                Skill(
                    name=name,
                    normalized_name=normalized,
                    category=cat,
                    category_id=categories[cat],
                )
            )
    session.commit()
    session.close()


def _mock_transport(state: dict | None = None):
    state = state or {}

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/repos/octocat/hello-world":
            return httpx.Response(
                200,
                json={
                    "id": 1296269,
                    "name": "hello-world",
                    "full_name": "octocat/hello-world",
                    "private": False,
                    "owner": {"login": "octocat"},
                    "html_url": "https://github.com/octocat/hello-world",
                    "description": "Sample repo",
                    "forks_count": 1,
                    "stargazers_count": 2,
                    "open_issues_count": 3,
                    "size": 42,
                    "language": "Python",
                    "default_branch": "main",
                    "visibility": "public",
                },
            )
        if path == "/repos/octocat/hello-world/languages":
            return httpx.Response(200, json={"Python": 7000, "JavaScript": 3000})
        if path == "/repos/octocat/hello-world/git/trees/main":
            return httpx.Response(
                200,
                json={
                    "tree": [
                        {"path": "frontend/src/App.tsx", "type": "blob"},
                        {"path": "frontend/package.json", "type": "blob"},
                        {"path": "backend/app/main.py", "type": "blob"},
                        {"path": "backend/requirements.txt", "type": "blob"},
                        {"path": "tsconfig.json", "type": "blob"},
                        {"path": "Dockerfile", "type": "blob"},
                        {"path": ".github/workflows/ci.yml", "type": "blob"},
                        {"path": "README.md", "type": "blob"},
                        {"path": "docs", "type": "tree"},
                    ]
                },
            )
        if path == "/repos/octocat/hello-world/contents/frontend/package.json":
            return httpx.Response(
                200,
                text='{"dependencies":{"react":"18.2.0","next":"14.0.0"},"devDependencies":{"typescript":"5.0.0"}}',
                headers={"content-type": "text/plain"},
            )
        if path == "/repos/octocat/hello-world/contents/backend/requirements.txt":
            return httpx.Response(200, text="fastapi==0.115.0\npsycopg[binary]\n")
        if path == "/repos/octocat/hello-world/readme":
            return httpx.Response(
                200,
                text="# Hello World\n\nA sample project using React and FastAPI.\n\n## Features\n- Demo",
            )
        if path == "/repos/octocat/private-repo":
            return httpx.Response(200, json={"id": 2, "private": True, "name": "private-repo"})
        if path == "/repos/octocat/missing":
            return httpx.Response(404, json={"message": "Not Found"})
        if path == "/repos/octocat/ratelimited":
            return httpx.Response(403, json={"message": "API rate limit exceeded"}, headers={"x-ratelimit-remaining": "0"})
        return httpx.Response(404, json={"message": "Not Found"})

    return httpx.MockTransport(handler)


def _mock_client():
    return GitHubClient(base_url="https://api.github.test", transport=_mock_transport())


def test_analyze_repository_happy_path(db, monkeypatch):
    _seed_skills()
    monkeypatch.setattr(repository_service, "get_github_client", _mock_client)
    client = _auth_client("gh@example.test")

    response = client.post(
        "/api/v1/github/repositories/analyze",
        json={"repository_url": "https://github.com/octocat/hello-world"},
        headers=_csrf(client),
    )
    assert response.status_code == 201
    data = response.json()
    assert data["repository"]["repository_name"] == "hello-world"
    assert data["repository"]["github_owner"] == "octocat"
    assert data["status"] == "completed"
    assert any(lang["language_name"] == "Python" for lang in data["languages"])
    tech_names = {t["technology_name"] for t in data["technologies"]}
    assert "React" in tech_names
    assert "Next.js" in tech_names
    assert "FastAPI" in tech_names
    assert "TypeScript" in tech_names
    # mapped skills
    mapped = {t["technology_name"]: t for t in data["technologies"]}
    assert mapped["React"]["skill_name"] == "React"
    assert mapped["React"]["confidence_level"] == "strong"
    assert "README" not in data["readme_summary"] or "Hello World" in data["readme_summary"]
    assert data["warnings"]


def test_analyze_invalid_url_rejected(db):
    client = _auth_client("badurl@example.test")
    for bad in [
        "http://github.com/octocat/hello-world",
        "https://evil.com/octocat/hello-world",
        "https://github.com/octocat/hello-world/tree/main",
        "https://user@github.com/octocat/hello-world",
        "https://github.com/octocat/hello-world.git?x=1",
        "file:///etc/passwd",
        "not-a-url",
    ]:
        response = client.post(
            "/api/v1/github/repositories/analyze",
            json={"repository_url": bad},
            headers=_csrf(client),
        )
        assert response.status_code == 400, bad


def test_analyze_private_missing_ratelimit(db, monkeypatch):
    _seed_skills()
    monkeypatch.setattr(repository_service, "get_github_client", _mock_client)
    client = _auth_client("errors@example.test")

    private = client.post(
        "/api/v1/github/repositories/analyze",
        json={"repository_url": "https://github.com/octocat/private-repo"},
        headers=_csrf(client),
    )
    assert private.status_code == 403
    assert "private" in private.json()["detail"].lower()

    missing = client.post(
        "/api/v1/github/repositories/analyze",
        json={"repository_url": "https://github.com/octocat/missing"},
        headers=_csrf(client),
    )
    assert missing.status_code == 404

    limited = client.post(
        "/api/v1/github/repositories/analyze",
        json={"repository_url": "https://github.com/octocat/ratelimited"},
        headers=_csrf(client),
    )
    assert limited.status_code == 429


def test_repository_listing_detail_history_delete_and_ownership(db, monkeypatch):
    _seed_skills()
    monkeypatch.setattr(repository_service, "get_github_client", _mock_client)
    owner = _auth_client("owner-gh@example.test")
    other = _auth_client("other-gh@example.test")

    created = owner.post(
        "/api/v1/github/repositories/analyze",
        json={"repository_url": "https://github.com/octocat/hello-world"},
        headers=_csrf(owner),
    ).json()
    repo_id = created["repository"]["id"]
    analysis_id = created["id"]

    listing = owner.get("/api/v1/github/repositories")
    assert listing.status_code == 200
    assert len(listing.json()) == 1
    assert listing.json()[0]["detected_technologies_count"] > 0

    detail = owner.get(f"/api/v1/github/repositories/{repo_id}")
    assert detail.status_code == 200
    assert detail.json()["id"] == analysis_id

    history = owner.get(f"/api/v1/github/repositories/{repo_id}/analyses")
    assert history.status_code == 200
    assert len(history.json()) == 1

    analysis = owner.get(f"/api/v1/github/analyses/{analysis_id}")
    assert analysis.status_code == 200

    # cross-user access denied
    assert other.get(f"/api/v1/github/repositories/{repo_id}").status_code == 404
    assert other.get(f"/api/v1/github/repositories/{repo_id}/analyses").status_code == 404
    assert other.get(f"/api/v1/github/analyses/{analysis_id}").status_code == 404
    assert other.delete(f"/api/v1/github/repositories/{repo_id}", headers=_csrf(other)).status_code == 404

    # delete
    assert owner.delete(f"/api/v1/github/repositories/{repo_id}", headers=_csrf(owner)).status_code == 204
    assert owner.get("/api/v1/github/repositories").json() == []


def test_analyze_requires_auth_and_csrf(db):
    anon = TestClient(create_app())
    assert (
        anon.post(
            "/api/v1/github/repositories/analyze",
            json={"repository_url": "https://github.com/octocat/hello-world"},
            headers=_csrf(anon),
        ).status_code
        == 401
    )
    client = _auth_client("csrf-gh@example.test")
    assert (
        client.post(
            "/api/v1/github/repositories/analyze",
            json={"repository_url": "https://github.com/octocat/hello-world"},
        ).status_code
        == 403
    )
