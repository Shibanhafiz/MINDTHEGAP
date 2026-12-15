from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import (
    GithubRepository,
    RepositoryAnalysis,
    RepositoryFile,
    RepositoryLanguage,
    RepositoryTechnology,
    Skill,
)
from app.schemas.github import (
    AnalysisDetail,
    LanguageStat,
    RepositorySummary,
    TechnologyEvidence,
)
from .client import GitHubClient, GitHubAPIError, MAX_FILE_BYTES, get_github_client
from .language_analyzer import analyze_languages
from .readme_analyzer import summarize_readme
from .skill_mapper import map_findings_to_skills
from .technology_detector import MANIFEST_PATHS, detect_technologies
from .url_validation import parse_repository_url

MAX_TREE_ENTRIES = 2000
MAX_MANIFEST_FILES = 20
ANALYSIS_VERSION = 1

RELEVANT_FILE_NAMES = {
    "package.json",
    "requirements.txt",
    "pyproject.toml",
    "setup.py",
    "pom.xml",
    "build.gradle",
    "tsconfig.json",
    "dockerfile",
    "docker-compose.yml",
    "compose.yaml",
    ".gitignore",
    "readme.md",
}
RELEVANT_DIR_NAMES = {
    "frontend",
    "backend",
    "src",
    "tests",
    "test",
    "docs",
    "public",
    "migrations",
    "alembic",
    ".github",
}


class RepositoryNotFoundError(AppError):
    pass


class RepositoryAccessError(AppError):
    pass


class RepositoryRateLimitError(AppError):
    pass


class RepositoryAnalysisError(AppError):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _pick_relevant_paths(tree_entries: list) -> list[str]:
    paths: list[str] = []
    for entry in tree_entries[:MAX_TREE_ENTRIES]:
        if isinstance(entry, dict):
            path = entry.get("path")
        else:
            path = entry
        if not isinstance(path, str):
            continue
        lower = path.lower()
        if lower.startswith(("node_modules/", "vendor/", ".venv/", "dist/", "build/")):
            continue
        name = lower.rsplit("/", 1)[-1]
        parent = lower.split("/", 1)[0] if "/" in lower else lower
        if name in RELEVANT_FILE_NAMES or parent in RELEVANT_DIR_NAMES:
            paths.append(path)
        elif name.endswith((".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".c", ".cpp")):
            paths.append(path)
        if len(paths) >= 500:
            break
    return paths


def _manifest_paths(file_paths: list[str]) -> list[str]:
    manifests = []
    for path in file_paths:
        name = path.rsplit("/", 1)[-1].lower()
        if name in MANIFEST_PATHS and path.count("/") <= 2:
            manifests.append(path)
    seen: set[str] = set()
    result = []
    for path in manifests:
        if path not in seen:
            seen.add(path)
            result.append(path)
    return result[:MAX_MANIFEST_FILES]


def _select_file_records(file_paths: list[str]) -> list[dict]:
    records: list[dict] = []
    seen: set[str] = set()
    for path in file_paths:
        lower = path.lower()
        name = lower.rsplit("/", 1)[-1]
        include = False
        file_type = "file"
        category = "structure"
        if name in MANIFEST_PATHS or name in {"tsconfig.json", "dockerfile", "docker-compose.yml", "compose.yaml"}:
            file_type = "config"
            category = "dependency" if name in MANIFEST_PATHS else "tooling"
            include = True
        elif lower.startswith(".github/workflows/"):
            file_type = "workflow"
            category = "tooling"
            include = True
        elif name in {"readme.md", "readme"}:
            file_type = "readme"
            category = "documentation"
            include = True
        if include and path not in seen:
            seen.add(path)
            records.append({"file_path": path, "file_type": file_type, "evidence_category": category})
    top_dirs = []
    for path in file_paths:
        if "/" in path:
            top = path.split("/", 1)[0]
            if top.lower() in RELEVANT_DIR_NAMES:
                top_dirs.append(top)
    for top in sorted(set(top_dirs)):
        marker = f"{top}/"
        if marker not in seen:
            seen.add(marker)
            records.append({"file_path": marker, "file_type": "directory", "evidence_category": "structure"})
    return records[:100]


def _language_name_from_path(path: str) -> str | None:
    lower = path.lower()
    if lower.endswith(".py"):
        return "Python"
    if lower.endswith((".js", ".jsx")):
        return "JavaScript"
    if lower.endswith((".ts", ".tsx")):
        return "TypeScript"
    if lower.endswith(".java"):
        return "Java"
    if lower.endswith((".c", ".h")):
        return "C"
    if lower.endswith((".cpp", ".cc", ".hpp")):
        return "C++"
    return None


def _fallback_languages(file_paths: list[str]) -> list[dict]:
    counts: dict[str, int] = {}
    for path in file_paths:
        name = _language_name_from_path(path)
        if name:
            counts[name] = counts.get(name, 0) + 1
    total = sum(counts.values())
    result = []
    for name, count in counts.items():
        pct = round(count / total * 100, 2) if total else 0.0
        result.append({"language_name": name, "bytes_count": count, "percentage": pct})
    result.sort(key=lambda item: (-item["bytes_count"], item["language_name"]))
    return result


def _fetch_repo_metadata(client: GitHubClient, owner: str, repo: str) -> dict:
    try:
        return client.get_json(f"/repos/{owner}/{repo}")
    except GitHubAPIError as exc:
        if exc.error_code == "not_found":
            raise RepositoryNotFoundError(
                "Repository not found. It may be private, deleted, or the URL may be incorrect."
            ) from exc
        if exc.error_code == "rate_limit":
            raise RepositoryRateLimitError(
                "GitHub API rate limit exceeded. Please try again later."
            ) from exc
        if exc.error_code == "forbidden":
            raise RepositoryAccessError(
                "GitHub denied access to this repository. It may be private or rate-limited."
            ) from exc
        if exc.error_code == "network":
            raise RepositoryAnalysisError(
                "Could not reach GitHub. Please try again later."
            ) from exc
        raise RepositoryAnalysisError("GitHub API request failed.") from exc


def _fetch_languages(client: GitHubClient, owner: str, repo: str) -> dict[str, int]:
    try:
        data = client.get_json(f"/repos/{owner}/{repo}/languages")
    except GitHubAPIError:
        return {}
    if not isinstance(data, dict):
        return {}
    result: dict[str, int] = {}
    for key, value in data.items():
        if isinstance(key, str) and isinstance(value, int) and value >= 0:
            result[key] = value
    return result


def _fetch_tree_paths(client: GitHubClient, owner: str, repo: str, default_branch: str) -> list[str]:
    try:
        data = client.get_json(
            f"/repos/{owner}/{repo}/git/trees/{default_branch}",
            params={"recursive": "1"},
        )
    except GitHubAPIError:
        return []
    tree = data.get("tree")
    if not isinstance(tree, list):
        return []
    paths: list[str] = []
    for entry in tree[:MAX_TREE_ENTRIES]:
        if not isinstance(entry, dict):
            continue
        entry_type = entry.get("type")
        path = entry.get("path")
        if not isinstance(path, str):
            continue
        if entry_type == "blob":
            paths.append(path)
        elif entry_type == "tree":
            paths.append(path + "/")
    return paths


def _fetch_manifest_contents(
    client: GitHubClient, owner: str, repo: str, manifest_paths: list[str]
) -> dict[str, str]:
    contents: dict[str, str] = {}
    for path in manifest_paths:
        try:
            text = client.get_file_text(f"/repos/{owner}/{repo}/contents/{path}")
        except GitHubAPIError:
            continue
        if len(text.encode("utf-8", errors="ignore")) > MAX_FILE_BYTES:
            continue
        contents[path] = text
        contents[path.rsplit("/", 1)[-1].lower()] = text
    return contents


def _fetch_readme(client: GitHubClient, owner: str, repo: str) -> str | None:
    try:
        return client.get_file_text(f"/repos/{owner}/{repo}/readme")
    except GitHubAPIError:
        return None


def _coerce_int(value) -> int | None:
    return value if isinstance(value, int) else None


def _coerce_str(value) -> str | None:
    return value if isinstance(value, str) else None


def _build_summary(metadata: dict, languages: list[dict], technologies: list[dict]) -> str:
    name = metadata.get("name") or "Repository"
    primary = metadata.get("language")
    lang_names = [item["language_name"] for item in languages[:3]]
    tech_names = [item["technology_name"] for item in technologies[:5]]
    parts = [f"Analyzed {name}."]
    if isinstance(primary, str) and primary:
        parts.append(f"Primary language: {primary}.")
    if lang_names:
        parts.append("Detected languages: " + ", ".join(lang_names) + ".")
    if tech_names:
        parts.append("Detected technologies: " + ", ".join(tech_names) + ".")
    else:
        parts.append("No mapped technologies were detected from supported manifests or files.")
    return " ".join(parts)


def _ensure_repo_owned(session: Session, user_id, repository_id: str) -> GithubRepository:
    try:
        parsed = uuid.UUID(str(repository_id))
    except (ValueError, TypeError):
        raise RepositoryNotFoundError("Repository not found.")
    repo = session.scalar(
        select(GithubRepository).where(
            GithubRepository.id == parsed, GithubRepository.user_id == user_id
        )
    )
    if repo is None:
        raise RepositoryNotFoundError("Repository not found.")
    return repo


def analyze_repository(
    session: Session, user_id, repository_url: str, client: GitHubClient | None = None
) -> AnalysisDetail:
    owner, repo_name = parse_repository_url(repository_url)
    client = client or get_github_client()

    metadata = _fetch_repo_metadata(client, owner, repo_name)
    if metadata.get("private") is True:
        raise RepositoryAccessError(
            "This repository is private. Only public repositories are supported."
        )

    gh_id = metadata.get("id")
    if not isinstance(gh_id, int):
        raise RepositoryAnalysisError("GitHub repository response was missing an id.")
    default_branch = _coerce_str(metadata.get("default_branch")) or "main"
    canonical_url = f"https://github.com/{owner}/{repo_name}"

    repo = session.scalar(
        select(GithubRepository).where(
            GithubRepository.user_id == user_id,
            GithubRepository.github_repository_id == gh_id,
        )
    )
    now = _now()
    if repo is None:
        repo = GithubRepository(
            user_id=user_id,
            github_owner=owner,
            repository_name=repo_name,
            repository_url=canonical_url,
            github_repository_id=gh_id,
            default_branch=default_branch,
            visibility="public",
        )
        session.add(repo)
        session.flush()

    repo.github_owner = owner
    repo.repository_name = repo_name
    repo.repository_url = canonical_url
    repo.github_repository_id = gh_id
    repo.default_branch = default_branch
    repo.description = _coerce_str(metadata.get("description"))
    repo.primary_language = _coerce_str(metadata.get("language"))
    repo.stars_count = _coerce_int(metadata.get("stargazers_count"))
    repo.forks_count = _coerce_int(metadata.get("forks_count"))
    repo.open_issues_count = _coerce_int(metadata.get("open_issues_count"))
    repo.repository_size = _coerce_int(metadata.get("size"))
    repo.visibility = "public"
    repo.updated_at = now

    language_bytes = _fetch_languages(client, owner, repo_name)
    tree_paths = _fetch_tree_paths(client, owner, repo_name, default_branch)
    relevant_paths = _pick_relevant_paths(tree_paths)
    manifest_paths = _manifest_paths(relevant_paths)
    manifest_contents = _fetch_manifest_contents(client, owner, repo_name, manifest_paths)
    readme_text = _fetch_readme(client, owner, repo_name)

    languages = analyze_languages(language_bytes)
    if not languages:
        languages = _fallback_languages(relevant_paths)

    findings = detect_technologies(relevant_paths, manifest_contents)
    findings = map_findings_to_skills(session, findings)
    file_records = _select_file_records(relevant_paths)
    readme_summary = summarize_readme(readme_text)

    analysis = RepositoryAnalysis(
        repository_id=repo.id,
        status="completed",
        analysis_version=ANALYSIS_VERSION,
        analyzed_at=now,
        completed_at=now,
        summary=_build_summary(metadata, languages, findings),
        readme_summary=readme_summary,
    )
    session.add(analysis)
    session.flush()

    for item in languages:
        session.add(
            RepositoryLanguage(
                analysis_id=analysis.id,
                language_name=item["language_name"],
                bytes_count=item["bytes_count"],
                percentage=item["percentage"],
            )
        )

    for finding in findings:
        session.add(
            RepositoryTechnology(
                analysis_id=analysis.id,
                skill_id=finding.get("skill_id"),
                technology_name=finding["technology_name"],
                detection_source=finding["detection_source"],
                evidence_description=finding.get("evidence_description"),
                confidence_level=finding["confidence_level"],
            )
        )

    for record in file_records:
        session.add(
            RepositoryFile(
                analysis_id=analysis.id,
                file_path=record["file_path"],
                file_type=record["file_type"],
                evidence_category=record["evidence_category"],
            )
        )

    session.commit()
    session.refresh(repo)
    session.refresh(analysis)
    return get_analysis_detail(session, user_id, str(analysis.id))


def get_repository_summary(session: Session, user_id, repository_id: str) -> RepositorySummary:
    repo = _ensure_repo_owned(session, user_id, repository_id)
    latest = session.scalar(
        select(RepositoryAnalysis)
        .where(RepositoryAnalysis.repository_id == repo.id)
        .order_by(RepositoryAnalysis.analyzed_at.desc())
    )
    tech_count = 0
    if latest is not None:
        tech_count = session.scalar(
            select(func.count())
            .select_from(RepositoryTechnology)
            .where(RepositoryTechnology.analysis_id == latest.id)
        ) or 0
    return RepositorySummary(
        id=str(repo.id),
        github_owner=repo.github_owner,
        repository_name=repo.repository_name,
        repository_url=repo.repository_url,
        description=repo.description,
        primary_language=repo.primary_language,
        stars_count=repo.stars_count,
        forks_count=repo.forks_count,
        open_issues_count=repo.open_issues_count,
        repository_size=repo.repository_size,
        default_branch=repo.default_branch,
        visibility=repo.visibility,
        last_analyzed_at=latest.analyzed_at if latest else None,
        analysis_status=latest.status if latest else None,
        detected_technologies_count=int(tech_count),
        updated_at=repo.updated_at,
    )


def list_repositories(
    session: Session, user_id, *, limit: int = 100, offset: int = 0
) -> list[RepositorySummary]:
    repos = session.scalars(
        select(GithubRepository)
        .where(GithubRepository.user_id == user_id)
        .order_by(GithubRepository.updated_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    if not repos:
        return []

    repo_ids = [repo.id for repo in repos]
    latest: dict = {}
    for repository_id, analysis in session.execute(
        select(RepositoryAnalysis.repository_id, RepositoryAnalysis)
        .where(RepositoryAnalysis.repository_id.in_(repo_ids))
        .order_by(RepositoryAnalysis.analyzed_at.desc())
    ).all():
        latest.setdefault(repository_id, analysis)

    tech_counts: dict = {}
    analysis_ids = [analysis.id for analysis in latest.values()]
    if analysis_ids:
        tech_counts = dict(
            session.execute(
                select(
                    RepositoryTechnology.analysis_id,
                    func.count(RepositoryTechnology.id),
                )
                .where(RepositoryTechnology.analysis_id.in_(analysis_ids))
                .group_by(RepositoryTechnology.analysis_id)
            ).all()
        )

    summaries = []
    for repo in repos:
        analysis = latest.get(repo.id)
        summaries.append(
            RepositorySummary(
                id=str(repo.id),
                github_owner=repo.github_owner,
                repository_name=repo.repository_name,
                repository_url=repo.repository_url,
                description=repo.description,
                primary_language=repo.primary_language,
                stars_count=repo.stars_count,
                forks_count=repo.forks_count,
                open_issues_count=repo.open_issues_count,
                repository_size=repo.repository_size,
                default_branch=repo.default_branch,
                visibility=repo.visibility,
                last_analyzed_at=analysis.analyzed_at if analysis else None,
                analysis_status=analysis.status if analysis else None,
                detected_technologies_count=int(tech_counts.get(analysis.id, 0)) if analysis else 0,
                updated_at=repo.updated_at,
            )
        )
    return summaries


def get_analysis_detail(session: Session, user_id, analysis_id: str) -> AnalysisDetail:
    try:
        parsed = uuid.UUID(str(analysis_id))
    except (ValueError, TypeError):
        raise RepositoryNotFoundError("Analysis not found.")
    row = session.execute(
        select(RepositoryAnalysis, GithubRepository)
        .join(GithubRepository, RepositoryAnalysis.repository_id == GithubRepository.id)
        .where(RepositoryAnalysis.id == parsed, GithubRepository.user_id == user_id)
    ).first()
    if row is None:
        raise RepositoryNotFoundError("Analysis not found.")
    analysis, repo = row
    languages = session.scalars(
        select(RepositoryLanguage)
        .where(RepositoryLanguage.analysis_id == analysis.id)
        .order_by(RepositoryLanguage.bytes_count.desc())
    ).all()
    technologies = session.execute(
        select(RepositoryTechnology, Skill.name)
        .outerjoin(Skill, RepositoryTechnology.skill_id == Skill.id)
        .where(RepositoryTechnology.analysis_id == analysis.id)
        .order_by(RepositoryTechnology.technology_name)
    ).all()
    files = session.scalars(
        select(RepositoryFile)
        .where(RepositoryFile.analysis_id == analysis.id)
        .order_by(RepositoryFile.file_path)
    ).all()
    return AnalysisDetail(
        id=str(analysis.id),
        repository=get_repository_summary(session, user_id, str(repo.id)),
        status=analysis.status,
        analyzed_at=analysis.analyzed_at,
        completed_at=analysis.completed_at,
        summary=analysis.summary,
        readme_summary=analysis.readme_summary,
        languages=[
            LanguageStat(
                language_name=item.language_name,
                bytes_count=item.bytes_count,
                percentage=item.percentage,
            )
            for item in languages
        ],
        technologies=[
            TechnologyEvidence(
                technology_name=tech.technology_name,
                skill_id=str(tech.skill_id) if tech.skill_id else None,
                skill_name=skill_name,
                detection_source=tech.detection_source,
                evidence_description=tech.evidence_description,
                confidence_level=tech.confidence_level,
            )
            for tech, skill_name in technologies
        ],
        files=[
            {
                "file_path": item.file_path,
                "file_type": item.file_type,
                "evidence_category": item.evidence_category,
            }
            for item in files
        ],
        warnings=[
            "Repository evidence is not proof of individual authorship.",
            "A dependency or language presence does not prove practical proficiency.",
            "README claims are shown separately and are not treated as technical evidence.",
        ],
    )


def get_repository_detail(session: Session, user_id, repository_id: str) -> AnalysisDetail:
    repo = _ensure_repo_owned(session, user_id, repository_id)
    latest = session.scalar(
        select(RepositoryAnalysis)
        .where(RepositoryAnalysis.repository_id == repo.id)
        .order_by(RepositoryAnalysis.analyzed_at.desc())
    )
    if latest is None:
        raise RepositoryNotFoundError("No analysis found for this repository.")
    return get_analysis_detail(session, user_id, str(latest.id))


def list_repository_analyses(session: Session, user_id, repository_id: str):
    repo = _ensure_repo_owned(session, user_id, repository_id)
    analyses = session.scalars(
        select(RepositoryAnalysis)
        .where(RepositoryAnalysis.repository_id == repo.id)
        .order_by(RepositoryAnalysis.analyzed_at.desc())
    ).all()
    return [
        {
            "id": str(item.id),
            "status": item.status,
            "analyzed_at": item.analyzed_at,
            "completed_at": item.completed_at,
            "summary": item.summary,
        }
        for item in analyses
    ]


def delete_repository(session: Session, user_id, repository_id: str) -> None:
    repo = _ensure_repo_owned(session, user_id, repository_id)
    session.delete(repo)
    session.commit()
