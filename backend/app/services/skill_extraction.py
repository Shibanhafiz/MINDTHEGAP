import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Skill, SkillCategory

# Common aliases -> normalized skill name present in catalogue.
ALIASES: dict[str, str] = {
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "nodejs": "node.js",
    "node": "node.js",
    "postgres": "postgresql",
    "postgre": "postgresql",
    "sklearn": "scikit-learn",
    "scikit learn": "scikit-learn",
    "github actions": "github",
    "ci/cd": "github",
    "ml": "machine learning",
    "dl": "deep learning",
    "nlp": "natural language processing",
}

NON_TECHNICAL = {
    "communication", "teamwork", "leadership", "problem solving", "english",
    "management", "collaboration", "presentation", "writing",
}

PREFERRED_SECTION = re.compile(
    r"(?im)^\s*(nice to have|preferred|bonus|good to have|optional|plus|desirable)\b.*$"
)
REQUIRED_SECTION = re.compile(
    r"(?im)^\s*(requirements|required|must have|minimum qualifications|what you need|responsibilities|you will)\b.*$"
)


@dataclass
class ExtractedSkill:
    skill_id: str
    skill_name: str
    category_name: str | None
    requirement_type: str
    matched_text: str
    evidence_snippet: str


def _normalize(text: str) -> str:
    text = text.lower().replace("’", "'")
    text = re.sub(r"[^a-z0-9+.#/\s-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _compile_name_pattern(name: str) -> re.Pattern[str]:
    # Boundary-aware matching; allows spaces/hyphens/dots/+/# in skill names.
    raw = name.lower()
    escaped = re.escape(raw)
    escaped = escaped.replace(r"\ ", r"[\s\-]+")
    # For very short ambiguous names like C, avoid matching inside C++, C#.
    if raw == "c":
        return re.compile(rf"(?<![a-z0-9]){escaped}(?![a-z0-9+.#])", re.IGNORECASE)
    # Avoid matching "js"/"ts" inside framework tokens like "react.js" / "next.ts".
    if raw in {"js", "ts"}:
        return re.compile(rf"(?<![a-z0-9.]){escaped}(?![a-z0-9])", re.IGNORECASE)
    return re.compile(rf"(?<![a-z0-9]){escaped}(?![a-z0-9])", re.IGNORECASE)


def _line_requirement_type(lines: list[str], line_index: int, default: str) -> str:
    # Look backward for the nearest section heading.
    for i in range(line_index, -1, -1):
        line = lines[i].strip()
        if PREFERRED_SECTION.match(line):
            return "preferred"
        if REQUIRED_SECTION.match(line):
            return "required"
    return default


def _snippet(text: str, start: int, end: int, window: int = 90) -> str:
    left = max(0, start - window)
    right = min(len(text), end + window)
    snippet = re.sub(r"\s+", " ", text[left:right]).strip()
    return snippet


def _catalogue_rows(session: Session):
    rows = session.execute(
        select(Skill.id, Skill.name, Skill.normalized_name, SkillCategory.name)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
    ).all()
    result = []
    for skill_id, name, normalized_name, category_name in rows:
        names = {name, normalized_name}
        # add aliases that resolve to this normalized skill name
        for alias, target in ALIASES.items():
            if target == normalized_name:
                names.add(alias)
        result.append((str(skill_id), name, normalized_name, category_name, sorted(names, key=len, reverse=True)))
    return result


def extract_skills_from_text(session: Session, raw_text: str) -> dict:
    lines = raw_text.splitlines() or [raw_text]
    # Build line start offsets for section classification.
    offsets = []
    pos = 0
    for line in lines:
        offsets.append(pos)
        pos += len(line) + 1

    # Heuristic: if JD has an explicit preferred section, keep default required; else required.

    def classify(start: int) -> str:
        line_index = 0
        for i, off in enumerate(offsets):
            if off <= start:
                line_index = i
            else:
                break
        # default to required unless clearly in preferred section
        return _line_requirement_type(lines, line_index, "required")

    found: dict[str, ExtractedSkill] = {}
    lowered = raw_text.lower()

    for skill_id, name, normalized_name, category_name, names in _catalogue_rows(session):
        best_match = None
        for candidate in names:
            pattern = _compile_name_pattern(candidate)
            m = pattern.search(lowered)
            if not m:
                continue
            if best_match is None or m.start() < best_match.start():
                best_match = m
        if best_match is None:
            continue
        req = classify(best_match.start())
        found[normalized_name] = ExtractedSkill(
            skill_id=skill_id,
            skill_name=name,
            category_name=category_name,
            requirement_type=req,
            matched_text=raw_text[best_match.start():best_match.end()].strip(),
            evidence_snippet=_snippet(raw_text, best_match.start(), best_match.end()),
        )

    required = []
    preferred = []
    for item in found.values():
        row = {
            "skill_id": item.skill_id,
            "skill_name": item.skill_name,
            "category_name": item.category_name,
            "requirement_type": item.requirement_type,
            "matched_text": item.matched_text,
            "evidence_snippet": item.evidence_snippet,
        }
        (preferred if item.requirement_type == "preferred" else required).append(row)

    required.sort(key=lambda x: x["skill_name"].lower())
    preferred.sort(key=lambda x: x["skill_name"].lower())

    # Unmatched technical-looking tokens/phrases: simple heuristic from common tech words.
    known_names = {n for *_, names in _catalogue_rows(session) for n in names}
    unmatched: list[str] = []
    # capture common tech tokens not in catalogue
    for token in re.findall(r"(?<![a-z0-9])[A-Za-z][A-Za-z0-9+.#-]{1,30}(?:\.[A-Za-z0-9+.#-]+)?(?![a-z0-9])", raw_text):
        norm = _normalize(token)
        if not norm or len(norm) < 2 or norm in NON_TECHNICAL:
            continue
        if norm in ALIASES or norm in known_names:
            continue
        # keep a small allowlist-like heuristic: looks technical
        if norm.upper() in {"API", "SQL", "AWS", "GCP", "CI", "CD"} or any(ch in token for ch in ".+#") or token.lower() in {"kubernetes","terraform","django","flask","redis","graphql","rust","golang","swift","kotlin","angular","vue","svelte"}:
            if norm not in {u.lower() for u in unmatched}:
                unmatched.append(token)
    unmatched = unmatched[:20]

    return {
        "required": required,
        "preferred": preferred,
        "unmatched_terms": unmatched,
        "note": "Deterministic catalogue-based extraction; not an AI model.",
    }
