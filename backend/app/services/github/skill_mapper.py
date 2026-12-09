"""Map detected technologies to the existing skill catalogue."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Skill

# Normalized technology name -> normalized skill name (as stored in skills.normalized_name)
TECHNOLOGY_TO_SKILL = {
    "python": "python",
    "javascript": "javascript",
    "typescript": "typescript",
    "java": "java",
    "react": "react",
    "next.js": "next.js",
    "nextjs": "next.js",
    "fastapi": "fastapi",
    "postgresql": "postgresql",
    "postgres": "postgresql",
    "mysql": "mysql",
    "mongodb": "mongodb",
    "docker": "docker",
    "scikit-learn": "scikit-learn",
    "scikit learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "machine learning": "machine learning",
    "deep learning": "deep learning",
    "natural language processing": "natural language processing",
    "git": "git",
    "github actions": "github",
    "github": "github",
    "html": "html",
    "css": "css",
    "linux": "linux",
    "c": "c",
}


def normalize_name(value: str) -> str:
    return " ".join(value.strip().lower().split())


def map_findings_to_skills(
    session: Session, findings: list[dict]
) -> list[dict]:
    """Attach a ``skill_id`` to each finding when a catalogue match exists."""
    if not findings:
        return findings

    # Build a lookup of normalized skill name -> id.
    rows = session.execute(select(Skill.id, Skill.normalized_name, Skill.name)).all()
    by_normalized = {row.normalized_name: row.id for row in rows}

    mapped = []
    for finding in findings:
        technology_name = finding["technology_name"]
        normalized = normalize_name(technology_name)
        skill_normalized = TECHNOLOGY_TO_SKILL.get(normalized, normalized)
        skill_id = by_normalized.get(skill_normalized)
        mapped.append({**finding, "skill_id": skill_id})
    return mapped
