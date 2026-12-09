import pytest

from app.services.github.language_analyzer import analyze_languages
from app.services.github.readme_analyzer import summarize_readme
from app.services.github.skill_mapper import normalize_name
from app.services.github.technology_detector import detect_technologies
from app.services.github.url_validation import InvalidRepositoryUrlError, parse_repository_url


def test_parse_repository_url_accepts_canonical_and_normalizes():
    assert parse_repository_url("https://github.com/octocat/Hello-World") == (
        "octocat",
        "Hello-World",
    )
    assert parse_repository_url("https://github.com/octocat/Hello-World.git") == (
        "octocat",
        "Hello-World",
    )
    assert parse_repository_url("https://github.com/octocat/Hello-World/") == (
        "octocat",
        "Hello-World",
    )


@pytest.mark.parametrize(
    "url",
    [
        "",
        "   ",
        "http://github.com/octocat/Hello-World",
        "https://evil.com/octocat/Hello-World",
        "https://github.com/octocat/Hello-World/tree/main",
        "https://user@github.com/octocat/Hello-World",
        "https://github.com/octocat",
        "https://github.com/octocat/Hello-World?tab=readme",
        "https://github.com/octocat/Hello-World#readme",
        "file:///etc/passwd",
        "not-a-url",
    ],
)
def test_parse_repository_url_rejects_unsafe_or_invalid(url):
    with pytest.raises(InvalidRepositoryUrlError):
        parse_repository_url(url)


def test_language_analysis_percentages():
    result = analyze_languages({"Python": 7000, "JavaScript": 3000})
    assert result[0]["language_name"] == "Python"
    assert result[0]["percentage"] == 70.0
    assert result[1]["language_name"] == "JavaScript"
    assert result[1]["percentage"] == 30.0


def test_technology_detection_uses_evidence_not_readme_claims():
    findings = detect_technologies(
        ["README.md", "notes.txt"],
        {"README.md": "This project uses React, FastAPI and Docker."},
    )
    names = {item["technology_name"] for item in findings}
    assert "React" not in names
    assert "FastAPI" not in names
    assert "Docker" not in names


def test_technology_detection_from_dependencies_and_files():
    findings = detect_technologies(
        ["frontend/package.json", "backend/requirements.txt", "tsconfig.json", "Dockerfile", ".github/workflows/ci.yml"],
        {
            "frontend/package.json": '{"dependencies":{"react":"18.2.0","next":"14.0.0"},"devDependencies":{"typescript":"5.0.0"}}',
            "backend/requirements.txt": "fastapi==0.115.0\npsycopg[binary]\n",
        },
    )
    by_name = {item["technology_name"]: item for item in findings}
    assert by_name["React"]["confidence_level"] == "strong"
    assert by_name["React"]["detection_source"] == "dependency"
    assert by_name["Next.js"]["detection_source"] == "dependency"
    assert by_name["FastAPI"]["detection_source"] == "dependency"
    assert by_name["TypeScript"]["confidence_level"] in {"strong", "moderate"}
    assert by_name["Docker"]["confidence_level"] == "strong"
    assert "GitHub Actions" in by_name


def test_readme_summarizer_strips_markup_and_limits():
    summary = summarize_readme("# Title\n\nThis is **bold** with a [link](https://example.com) and `code`.\n\n```js\nalert('x')\n```\n")
    assert summary is not None
    assert "Title" in summary
    assert "link" in summary
    assert "alert" not in summary
    assert "<" not in summary


def test_normalize_name():
    assert normalize_name("  Scikit-Learn  ") == "scikit-learn"
