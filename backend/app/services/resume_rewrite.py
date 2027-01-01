import json
import logging
import re
import uuid
from typing import Optional, Dict, Any, List, Set, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models import Resume, JobDescription, ResumeAnalysis, ResumeRewrite

logger = logging.getLogger(__name__)


# --- Deterministic, section-aware resume rewriting (no external AI required) ---
# Rules are intentionally conservative: they improve tone, structure, action verbs,
# grammar and presentation while preserving every factual claim in the original text.

_GERUND_TO_PAST: Dict[str, str] = {
    "analyzing": "Analyzed",
    "assisting": "Supported",
    "automating": "Automated",
    "building": "Built",
    "collecting": "Collected",
    "configuring": "Configured",
    "coordinating": "Coordinated",
    "creating": "Created",
    "deploying": "Deployed",
    "designing": "Designed",
    "developing": "Developed",
    "documenting": "Documented",
    "fixing": "Resolved",
    "helping": "Supported",
    "implementing": "Implemented",
    "leading": "Led",
    "maintaining": "Maintained",
    "managing": "Managed",
    "monitoring": "Monitored",
    "optimizing": "Optimized",
    "organizing": "Organized",
    "participating": "Contributed",
    "planning": "Planned",
    "presenting": "Presented",
    "processing": "Processed",
    "researching": "Researched",
    "resolving": "Resolved",
    "reviewing": "Reviewed",
    "supporting": "Supported",
    "testing": "Tested",
    "training": "Trained",
    "troubleshooting": "Troubleshot",
    "updating": "Updated",
    "writing": "Wrote",
}

_SOFT_SKILL_TERMS = (
    "communication",
    "collaboration",
    "teamwork",
    "leadership",
    "mentoring",
    "problem solving",
    "problem-solving",
    "time management",
    "presentation",
    "adaptability",
    "critical thinking",
    "organization",
    "writing",
    "customer service",
    "interpersonal",
)

_BUZZWORD_WITH_SEP = re.compile(
    r"(?:(?:\s+and\s+)|(?:\s*,\s*))?"
    r"(\b(?:results?-driven|results?-oriented|hard-?working|highly motivated|"
    r"self-starter|team player|detail-oriented|passionate|proven track record)\b)",
    re.IGNORECASE,
)

_ARTIFACT_TERMS = (
    "api", "app", "application", "website", "tool", "system", "feature",
    "dashboard", "service", "database", "script", "model", "pipeline",
    "report", "platform", "interface", "prototype", "bot", "chatbot",
    "library", "module", "component", "page", "portal", "server",
    "backend", "frontend", "widget", "form", "workflow", "automation",
)

_STOPWORDS = {
    "and", "the", "for", "with", "from", "that", "this", "have", "has", "had",
    "will", "would", "can", "could", "should", "are", "was", "were", "been",
    "being", "into", "your", "our", "their", "they", "them", "their", "about",
    "using", "used", "work", "working", "experience", "skills", "knowledge",
    "strong", "good", "great", "able", "ability", "role", "team", "years",
    "year", "candidate", "looking", "seeking", "required", "requirements",
    "responsibilities", "preferred", "plus", "must", "job", "company",
    "develop", "developer", "engineer", "engineering", "software", "building",
}

_SKILL_HEADER_PATTERN = re.compile(
    r"^(?:technical|other|core|soft|additional|relevant to[^:]*|languages|"
    r"frameworks|tools|databases|cloud[^:]*|skills)\s*:\s*",
    re.IGNORECASE,
)

_EMBEDDED_SKILL_HEADER = re.compile(
    r"\b(?:technical\s+skills|other\s+skills|core\s+skills|soft\s+skills|"
    r"additional\s+skills|relevant\s+skills|skills)\s*:\s*",
    re.IGNORECASE,
)

_EXPLANATION_MAP: Dict[str, Dict[str, str]] = {
    "removed_first_person": {
        "category": "tone",
        "title": "Removed first-person filler",
        "description": "Removed 'I ...' phrasing so the section reads like a resume while keeping the same facts.",
    },
    "improved_tone": {
        "category": "tone",
        "title": "Improved professional tone",
        "description": "Replaced casual phrasing with concise, professional resume wording without adding claims.",
    },
    "strengthened_action_verbs": {
        "category": "impact",
        "title": "Strengthened action verbs",
        "description": "Replaced weak or passive openers with direct, fact-preserving action verbs.",
    },
    "removed_repetitive_wording": {
        "category": "clarity",
        "title": "Removed repetitive wording",
        "description": "Removed repeated buzzwords and redundant phrasing without dropping experience or skills.",
    },
    "fixed_grammar": {
        "category": "clarity",
        "title": "Improved grammar and punctuation",
        "description": "Corrected capitalization, spacing and sentence endings for consistent readability.",
    },
    "normalized_formatting": {
        "category": "structure",
        "title": "Normalized formatting",
        "description": "Standardized bullets, spacing and line formatting for a clearer, scannable layout.",
    },
    "grouped_skills": {
        "category": "structure",
        "title": "Grouped existing skills",
        "description": "Organized the candidate's existing skills into clear categories without adding new skills.",
    },
    "removed_duplicate_skills": {
        "category": "clarity",
        "title": "Removed duplicate skills",
        "description": "Deduplicated repeated skill entries while preserving every distinct skill.",
    },
    "prioritized_supported_skills": {
        "category": "alignment",
        "title": "Prioritized relevant existing skills",
        "description": "Listed job-description skills that already appear in the resume first; no new skills were added.",
    },
    "highlighted_supported_keywords": {
        "category": "alignment",
        "title": "Highlighted supported keywords",
        "description": "Surfaced job-description terms that are already evidenced by the resume's own skills.",
    },
    "formatted_credentials": {
        "category": "structure",
        "title": "Formatted credentials for readability",
        "description": "Placed certifications and education entries in a consistent list while preserving institutions, qualifications and dates.",
    },
}


def _json_dict(value: Any) -> Dict[str, Any]:
    """Best-effort parse of a JSON object stored in a text column."""
    if isinstance(value, dict):
        return value
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except (json.JSONDecodeError, TypeError):
            return {}
        return parsed if isinstance(parsed, dict) else {}
    return {}


def _json_list(value: Any) -> List[str]:
    """Normalize a list-like value (list or JSON string) into strings."""
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except (json.JSONDecodeError, TypeError):
            return [value.strip()]
        if isinstance(parsed, list):
            return [str(item).strip() for item in parsed if str(item).strip()]
        return [value.strip()]
    return []


def _collapse_whitespace(text: str) -> str:
    return re.sub(r"[ \t]+", " ", text.replace("\r\n", "\n")).strip()


def _capitalize_first(text: str) -> str:
    if not text:
        return text
    return text[0].upper() + text[1:]


def _sentence_case(text: str) -> str:
    return re.sub(r"([.!?]\s+)([a-z])", lambda m: m.group(1) + m.group(2).upper(), text)


def _ensure_terminal_punctuation(text: str) -> str:
    result = text.strip()
    if result and result[-1] not in ".!?;:":
        return result + "."
    return result


def _whole_word_in(text: str, term: str) -> bool:
    """Case-insensitive whole-token check that tolerates C++, C#, .NET, etc."""
    needle = term.strip().lower()
    if not needle:
        return False
    return re.search(
        r"(?<![a-z0-9])" + re.escape(needle) + r"(?![a-z0-9])",
        text.lower(),
    ) is not None


def _strip_first_person(text: str) -> Tuple[str, bool]:
    """Remove redundant first-person resume openers without changing meaning."""
    original = text
    patterns = (
        r"^I\s+am\s+(?:a|an)\s+",
        r"^I\s+have\s+worked\s+as\s+(?:a|an)\s+",
        r"^I\s+work\s+as\s+(?:a|an)\s+",
        r"^I\s+am\s+worked\s+as\s+(?:a|an)\s+",
        r"^My\s+role\s+(?:is|was)\s+(?:a|an)\s+",
        r"^I\s+",
    )
    for pattern in patterns:
        match = re.match(pattern, text, re.IGNORECASE)
        if match:
            text = text[match.end():]
            break
    return text, text != original


def _past_tense(gerund: str) -> Optional[str]:
    return _GERUND_TO_PAST.get(gerund.lower())


def _convert_coordinated_gerunds(tail: str) -> str:
    """Convert 'and <gerund>' in a coordinated responsibility clause to past tense."""
    return re.sub(
        r"(?i)\band\s+([a-z]+ing)\b",
        lambda m: " and " + (_past_tense(m.group(1)) or m.group(1)).lower(),
        tail,
    )


def _apply_action_verbs(text: str, *, allow_artifact_built: bool = True, depth: int = 0) -> Tuple[str, Set[str]]:
    """Improve weak openers while preserving the remainder of the clause verbatim."""
    tags: Set[str] = set()
    result = _collapse_whitespace(text)
    if not result:
        return result, tags

    stripped, removed_first_person = _strip_first_person(result)
    if removed_first_person:
        result = stripped
        tags.add("removed_first_person")

    if depth == 0:
        duties = re.match(r"^duties\s+included\s+(.+)$", result, re.IGNORECASE)
        if duties:
            inner, inner_tags = _apply_action_verbs(
                duties.group(1), allow_artifact_built=allow_artifact_built, depth=1
            )
            result = _capitalize_first(inner)
            tags |= inner_tags
            tags.add("strengthened_action_verbs")
            return result, tags

    rules: List[Tuple[str, Any]] = [
        (
            r"^(?:was\s+)?responsible\s+for\s+([a-z]+ing)\b(.*)$",
            lambda m: (
                (_past_tense(m.group(1)) + _convert_coordinated_gerunds(m.group(2)))
                if _past_tense(m.group(1)) else None
            ),
        ),
        (
            r"^(?:was\s+)?responsible\s+for\s+(.+)$",
            lambda m: "Handled " + m.group(1),
        ),
        (
            r"^tasked\s+with\s+([a-z]+ing)\b(.*)$",
            lambda m: (
                (_past_tense(m.group(1)) + _convert_coordinated_gerunds(m.group(2)))
                if _past_tense(m.group(1)) else None
            ),
        ),
        (r"^tasked\s+with\s+(.+)$", lambda m: "Handled " + m.group(1)),
        (
            r"^(?:was\s+)?in\s+charge\s+of\s+([a-z]+ing)\b(.*)$",
            lambda m: (
                (_past_tense(m.group(1)) + _convert_coordinated_gerunds(m.group(2)))
                if _past_tense(m.group(1)) else None
            ),
        ),
        (r"^(?:was\s+)?in\s+charge\s+of\s+(.+)$", lambda m: "Managed " + m.group(1)),
        (r"^worked\s+on\s+(.+)$", lambda m: "Contributed to " + m.group(1)),
        (r"^helped\s+build\s+(.+)$", lambda m: "Contributed to building " + m.group(1)),
        (r"^helped\s+(?:with|in)\s+(.+)$", lambda m: "Supported " + m.group(1)),
        (r"^assisted\s+(?:with|in)\s+(.+)$", lambda m: "Supported " + m.group(1)),
        (r"^participated\s+in\s+(.+)$", lambda m: "Contributed to " + m.group(1)),
        (r"^worked\s+as\s+(.+)$", lambda m: "Served as " + m.group(1)),
        (r"^fixed\s+(.+)$", lambda m: "Resolved " + m.group(1)),
        (r"^did\s+(.+)$", lambda m: "Performed " + m.group(1)),
        (
            r"^got\s+(.+)$",
            lambda m: "Earned " + m.group(1),
        ),
        (
            r"^was\s+awarded\s+(.+)$",
            lambda m: "Received " + m.group(1),
        ),
    ]

    for pattern, handler in rules:
        match = re.match(pattern, result, re.IGNORECASE)
        if not match:
            continue
        replacement = handler(match)
        if replacement and replacement != result:
            result = replacement
            tags.add("strengthened_action_verbs")
            break

    if (
        allow_artifact_built
        and "strengthened_action_verbs" not in tags
    ):
        made = re.match(r"^made\s+(.+)$", result, re.IGNORECASE)
        if made and any(_whole_word_in(made.group(1), term) for term in _ARTIFACT_TERMS):
            result = "Built " + made.group(1)
            tags.add("strengthened_action_verbs")

    casual = re.match(r"^(?:good|great)\s+at\s+(.+)$", result, re.IGNORECASE)
    if casual and "strengthened_action_verbs" not in tags:
        result = "Skilled in " + casual.group(1)
        tags.add("improved_tone")

    if result != _collapse_whitespace(text):
        result = _capitalize_first(result)
    return result, tags


def _polish_line(text: str, *, force_punctuation: bool = True) -> Tuple[str, bool]:
    """Fix common grammar/presentation issues in a line of resume text."""
    original = _collapse_whitespace(text)
    result = re.sub(r"\bto\s+made\b", "to build", original, flags=re.IGNORECASE)
    result = re.sub(r"\s+([,.;:!?])", r"\1", result)
    result = re.sub(r"\bi\b", "I", result)
    result = _capitalize_first(_sentence_case(result))
    if (
        force_punctuation
        and result
        and result[-1] not in ".!?;:"
        and len(result.split()) >= 3
        and not re.search(r"\b(?:19|20)\d{2}$", result)
    ):
        result += "."
    return result, result != original


def _dedupe_buzzwords(text: str) -> Tuple[str, bool]:
    """Remove repeated filler adjectives while preserving unique wording."""
    seen: Set[str] = set()

    def replace(match: re.Match) -> str:
        key = re.sub(r"\s+", " ", match.group(1).strip().lower())
        if key in seen:
            return ""
        seen.add(key)
        return match.group(0)

    result = _BUZZWORD_WITH_SEP.sub(replace, text)
    result = re.sub(r"(?:,\s*){2,}", ", ", result)
    result = re.sub(r"\s+and\s+(?=[,.;!?]|$)", "", result, flags=re.IGNORECASE)
    result = re.sub(r"\s+([,.;:!?])", r"\1", result)
    result = _collapse_whitespace(result)
    return result, result != _collapse_whitespace(text)


def _looks_like_header(line: str) -> bool:
    """Header lines (job title, employer, dates) should not be reworded."""
    if re.match(r"^(?:I|We|My)\b", line, re.IGNORECASE):
        return False
    if re.search(
        r"\b(?:i|we|my|responsible|worked|helped|assisted|got|was|did|made|"
        r"fixed|used|built|led|developed|created|managed|maintained|received|earned)\b",
        line,
        re.IGNORECASE,
    ):
        return False
    if len(line.split()) > 8:
        return False
    if re.search(r"\b(?:19|20)\d{2}\b|@", line):
        return True
    if re.match(r"^[A-Z][^.!?]{2,50}(?:\s+at\s+|\s*\|\s*|\s+—\s+)", line):
        return True
    return False


def _rewrite_lines(
    original: str,
    *,
    allow_artifact_built: bool = True,
    achievement_style: bool = False,
) -> Tuple[str, Set[str]]:
    """Rewrite description/responsibility lines while preserving header lines."""
    tags: Set[str] = set()
    output: List[str] = []
    for raw_line in original.splitlines():
        line = _collapse_whitespace(raw_line)
        if not line:
            continue
        bullet = ""
        match = re.match(r"^[-*•]\s+(.*)$", line)
        if match:
            bullet = "- "
            content = match.group(1)
        else:
            content = line

        header = _looks_like_header(content) and not bullet
        if not header:
            content, action_tags = _apply_action_verbs(
                content, allow_artifact_built=allow_artifact_built
            )
            tags |= action_tags
            strong = bool(action_tags)
            if not strong and achievement_style:
                got = re.match(r"^got\s+(.+)$", content, re.IGNORECASE)
                if got:
                    content = "Earned " + got.group(1)
                    tags.add("strengthened_action_verbs")
                    strong = True
            content, polish_changed = _polish_line(content, force_punctuation=not header)
            if polish_changed and not strong:
                tags.add("fixed_grammar")
            content, dedupe_changed = _dedupe_buzzwords(content)
            if dedupe_changed:
                tags.add("removed_repetitive_wording")
        else:
            content, polish_changed = _polish_line(content, force_punctuation=False)
            if polish_changed:
                tags.add("normalized_formatting")
        output.append((bullet + content) if bullet else content)

    rewritten = "\n".join(output)
    if rewritten != _collapse_whitespace(original) and not tags:
        tags.add("normalized_formatting")
    return rewritten, tags


def _parse_skills(original: str) -> Tuple[List[str], bool]:
    """Split raw skill text into distinct entries without inventing any skill."""
    seen: Set[str] = set()
    skills: List[str] = []
    duplicates = False
    for raw_line in original.splitlines():
        line = _collapse_whitespace(raw_line)
        if not line:
            continue
        # Remove leading header (e.g. "Technical Skills:") and any embedded headers
        # that appear when list items are joined into one line.
        line = _SKILL_HEADER_PATTERN.sub("", line)
        line = _EMBEDDED_SKILL_HEADER.sub("", line)
        line = re.sub(r"^[-*•]\s*", "", line)
        for part in re.split(r"[,;]+|\s+and\s+", line):
            skill = _collapse_whitespace(part).strip(" .")
            skill = _EMBEDDED_SKILL_HEADER.sub("", skill).strip(" .")
            if not skill:
                continue
            key = skill.lower()
            if key in seen:
                duplicates = True
                continue
            seen.add(key)
            skills.append(skill)
    return skills, duplicates


def _classify_skill(skill: str) -> str:
    low = skill.lower()
    if any(term in low for term in _SOFT_SKILL_TERMS):
        return "other"
    return "technical"


def _resume_corpus(resume: Resume) -> str:
    return " ".join([
        str(getattr(resume, "extracted_text", None) or ""),
        json.dumps(_json_dict(getattr(resume, "structured_data", None))),
    ])


def _jd_keyword_candidates(
    job_description: Optional[JobDescription],
    analysis: Optional[ResumeAnalysis],
) -> List[str]:
    parts: List[str] = []
    if job_description is not None:
        parts.append(str(job_description.title or ""))
        parts.append(str(getattr(job_description, "raw_text", "") or ""))
        extracted = getattr(job_description, "extracted_skills", None)
        if isinstance(extracted, dict):
            for value in extracted.values():
                parts.extend(_json_list(value))
        else:
            parts.extend(_json_list(extracted))
    kw_analysis = _json_dict(getattr(analysis, "keyword_analysis", None))
    parts.extend(_json_list(kw_analysis.get("matched")))
    parts.extend(_json_list(kw_analysis.get("missing")))

    tokens: List[str] = []
    seen: Set[str] = set()
    for token in re.findall(r"[A-Za-z0-9][A-Za-z0-9+#.\-]{1,}", " ".join(parts).lower()):
        cleaned = token.strip(".-")
        if len(cleaned) < 3 or cleaned in _STOPWORDS or cleaned in seen:
            continue
        seen.add(cleaned)
        tokens.append(cleaned)
    return tokens[:40]


def _supported_jd_keywords(
    resume: Resume,
    job_description: Optional[JobDescription],
    analysis: Optional[ResumeAnalysis],
) -> List[str]:
    if job_description is None and analysis is None:
        return []
    corpus = _resume_corpus(resume).lower()
    return [
        keyword
        for keyword in _jd_keyword_candidates(job_description, analysis)
        if _whole_word_in(corpus, keyword)
    ][:12]


def _rewrite_summary(
    original: str,
    *,
    structured: Dict[str, Any],
    supported_keywords: List[str],
) -> Tuple[str, Set[str]]:
    tags: Set[str] = set()
    result = _collapse_whitespace(original)
    if not result:
        return "", tags

    sentences = re.split(r"(?<=[.!?])\s+", result)
    rewritten_sentences: List[str] = []
    for sentence in sentences:
        sentence, action_tags = _apply_action_verbs(sentence, allow_artifact_built=False)
        tags |= action_tags
        sentence, polish_changed = _polish_line(sentence, force_punctuation=True)
        sentence, dedupe_changed = _dedupe_buzzwords(sentence)
        if polish_changed and not action_tags:
            tags.add("fixed_grammar")
        if dedupe_changed:
            tags.add("removed_repetitive_wording")
        if sentence:
            rewritten_sentences.append(sentence)
    rewritten = " ".join(rewritten_sentences)
    rewritten, dedupe_changed = _dedupe_buzzwords(rewritten)
    if dedupe_changed:
        tags.add("removed_repetitive_wording")

    # Surface JD keywords only when they are literally present in the candidate's
    # own skills and not already mentioned in the summary.
    if supported_keywords:
        structured_skills, _ = _parse_skills("\n".join(_json_list(structured.get("skills"))))
        aligned = [
            skill for skill in structured_skills
            if any(_whole_word_in(skill, kw) for kw in supported_keywords)
            and not _whole_word_in(rewritten, skill)
        ][:3]
        if aligned:
            rewritten = (
                rewritten.rstrip() + " Relevant skills: " + ", ".join(aligned) + "."
            )
            tags.add("highlighted_supported_keywords")

    return rewritten.strip(), tags


def _rewrite_skills_section(
    original: str,
    *,
    supported_keywords: List[str],
    job_title: Optional[str],
) -> Tuple[str, Set[str]]:
    tags: Set[str] = set()
    skills, duplicates = _parse_skills(original)
    if not skills:
        return "", tags
    if duplicates:
        tags.add("removed_duplicate_skills")

    technical = [s for s in skills if _classify_skill(s) == "technical"]
    other = [s for s in skills if _classify_skill(s) == "other"]
    if supported_keywords and job_title:
        aligned = [
            s for s in technical
            if any(_whole_word_in(s, kw) for kw in supported_keywords)
        ]
        if aligned:
            technical = aligned + [s for s in technical if s not in aligned]
            tags.add("prioritized_supported_skills")

    sections: List[str] = []
    if technical:
        sections.append("Technical Skills: " + ", ".join(technical))
    if other:
        sections.append("Other Skills: " + ", ".join(other))
    rewritten = "\n".join(sections)

    # If the content is already in canonical grouped form (possibly joined by
    # commas/newlines in storage), avoid unnecessary churn.
    normalized_original = _collapse_whitespace(original).lower()
    normalized_rewritten = _collapse_whitespace(rewritten.replace("\n", ", ")).lower()
    already_canonical = (
        normalized_original == normalized_rewritten
        and ("technical skills:" in normalized_original or "other skills:" in normalized_original)
        and not duplicates
        and "prioritized_supported_skills" not in tags
    )
    if already_canonical:
        return original.strip(), set()

    if rewritten != original.strip():
        tags.add("grouped_skills")
    return rewritten, tags


def _rewrite_certifications_education(original: str) -> Tuple[str, Set[str]]:
    tags: Set[str] = set()
    output: List[str] = []
    for raw_line in original.splitlines():
        line = _collapse_whitespace(raw_line)
        if not line:
            continue
        labeled = re.match(r"^(certifications?|education)\s*:\s*(.*)$", line, re.IGNORECASE)
        if labeled:
            label = "Certifications" if "cert" in labeled.group(1).lower() else "Education"
            output.append(label)
            items = [item.strip() for item in re.split(r";\s*", labeled.group(2)) if item.strip()]
            output.extend(f"- {item}" for item in items)
            tags.add("formatted_credentials")
            continue
        header = re.match(r"^(certifications?|education)$", line, re.IGNORECASE)
        if header:
            output.append("Certifications" if "cert" in header.group(1).lower() else "Education")
            continue
        polished, changed = _polish_line(line, force_punctuation=False)
        if changed:
            tags.add("normalized_formatting")
        output.append(polished)
    return "\n".join(output), tags


def _rewrite_section(
    section_key: str,
    original: str,
    *,
    structured: Dict[str, Any],
    supported_keywords: List[str],
    job_title: Optional[str],
) -> Tuple[str, Set[str]]:
    if not original.strip():
        return "", set()
    if section_key == "professional_summary":
        return _rewrite_summary(
            original, structured=structured, supported_keywords=supported_keywords
        )
    if section_key == "skills":
        return _rewrite_skills_section(
            original, supported_keywords=supported_keywords, job_title=job_title
        )
    if section_key == "certifications_education":
        return _rewrite_certifications_education(original)
    if section_key == "achievements":
        return _rewrite_lines(original, achievement_style=True)
    return _rewrite_lines(original)


def _classify_section(section: str) -> str:
    """Classify which resume section this belongs to."""
    section_lower = section.lower().strip()
    if any(kw in section_lower for kw in ["summary", "profile", "objective"]):
        return "professional_summary"
    elif any(kw in section_lower for kw in ["experience", "work", "employment", "job"]):
        return "work_experience"
    elif any(kw in section_lower for kw in ["project", "projects"]):
        return "project_descriptions"
    elif any(kw in section_lower for kw in ["skill", "skills", "technologies"]):
        return "skills"
    elif any(kw in section_lower for kw in ["achievement", "achievements", "award"]):
        return "achievements"
    elif any(kw in section_lower for kw in ["certification", "education", "degree"]):
        return "certifications_education"
    return section


def _extract_section_content(resume: Resume, section_key: str) -> str:
    """Extract the original content for a given section from structured upload data.

    Returns an empty string when the section is absent rather than falling back to
    unrelated raw text, so no section is rewritten from the wrong content.
    """
    structured = _json_dict(getattr(resume, "structured_data", None))
    if not structured:
        return ""

    if section_key == "professional_summary":
        summary = structured.get("professional_summary")
        return summary.strip() if isinstance(summary, str) and summary.strip() else ""
    if section_key == "work_experience":
        items = _json_list(structured.get("work_experience"))
        return "\n".join(items)
    if section_key == "project_descriptions":
        items = _json_list(structured.get("projects"))
        return "\n".join(items)
    if section_key == "skills":
        items = _json_list(structured.get("skills"))
        return ", ".join(items)
    if section_key == "achievements":
        items = _json_list(structured.get("achievements"))
        return "\n".join(items)
    if section_key == "certifications_education":
        parts: List[str] = []
        certifications = _json_list(structured.get("certifications"))
        education = _json_list(structured.get("education"))
        if certifications:
            parts.append("Certifications: " + "; ".join(certifications))
        if education:
            parts.append("Education: " + "; ".join(education))
        return "\n".join(parts)
    return ""


def _build_explanation(
    section_key: str,
    original: str,
    rewritten: str,
    change_tags: Set[str],
    kw_analysis: Dict[str, Any],
    matched_skills: List[str],
    missing_skills: List[str],
    job_description: Optional[JobDescription],
    supported_keywords: List[str],
) -> List[Dict[str, str]]:
    """Describe only changes that actually happened, plus clearly labelled guidance."""
    if not original.strip():
        return [{
            "category": "no_change",
            "title": "No content available",
            "description": "No structured content was found for this section; no rewrite was generated.",
        }]
    if rewritten.strip() == original.strip():
        return [{
            "category": "no_change",
            "title": "Content review",
            "description": "The original wording already met clarity and presentation checks; no unnecessary rewrite was applied.",
        }]

    explanations: List[Dict[str, str]] = []
    ordered_tags = [
        "removed_first_person",
        "improved_tone",
        "strengthened_action_verbs",
        "removed_repetitive_wording",
        "fixed_grammar",
        "normalized_formatting",
        "grouped_skills",
        "removed_duplicate_skills",
        "prioritized_supported_skills",
        "highlighted_supported_keywords",
        "formatted_credentials",
    ]
    for tag in ordered_tags:
        if tag in change_tags and _EXPLANATION_MAP[tag] not in explanations:
            explanations.append(_EXPLANATION_MAP[tag])

    if job_description is not None and supported_keywords:
        retained = [kw for kw in supported_keywords if _whole_word_in(rewritten, kw)][:6]
        if retained:
            target = job_description.title or "the target role"
            explanations.append({
                "category": "alignment",
                "title": "Job-description alignment",
                "description": f"Retained resume-supported terms relevant to {target}: {', '.join(retained)}.",
            })

    corpus = ""
    missing_terms: List[str] = []
    raw_missing = _json_list(kw_analysis.get("missing")) + list(missing_skills)
    for term in raw_missing:
        if term and not _whole_word_in(original, term) and term.lower() not in missing_terms:
            missing_terms.append(term.lower())
    if job_description is not None and missing_terms:
        explanations.append({
            "category": "guidance",
            "title": "Job-description gaps (not added)",
            "description": "Terms missing from the resume were not inserted: " + ", ".join(missing_terms[:5]) + ".",
        })

    if not explanations:
        explanations.append(_EXPLANATION_MAP["normalized_formatting"])
    return explanations


def generate_rewrite(
    resume: Resume,
    job_description: Optional[JobDescription],
    section: str,
    analysis: Optional[ResumeAnalysis] = None,
) -> Dict[str, Any]:
    """Generate a deterministic, section-aware rewrite from existing resume content.

    Improves professional wording, action verbs, clarity and structure without
    inventing achievements, metrics, skills, experience or qualifications.
    """
    section_key = _classify_section(section)

    kw_analysis: Dict[str, Any] = {}
    matched_skills: List[str] = []
    missing_skills: List[str] = []
    if analysis:
        kw_analysis = _json_dict(getattr(analysis, "keyword_analysis", None))
        skill_matches = _json_dict(getattr(analysis, "skill_matches", None))
        matched_skills = _json_list(skill_matches.get("matched"))
        missing_skills = _json_list(skill_matches.get("missing"))

        if not matched_skills and not missing_skills:
            breakdown = _json_dict(getattr(analysis, "score_breakdown", None))
            matched_skills = _json_list(breakdown.get("matched_skills"))
            missing_skills = _json_list(breakdown.get("missing_skills"))

    supported_keywords = _supported_jd_keywords(resume, job_description, analysis)
    structured = _json_dict(getattr(resume, "structured_data", None))
    original_content = _extract_section_content(resume, section_key)
    rewritten, change_tags = _rewrite_section(
        section_key,
        original_content,
        structured=structured,
        supported_keywords=supported_keywords,
        job_title=(job_description.title if job_description else None),
    )
    explanations = _build_explanation(
        section_key,
        original_content,
        rewritten,
        change_tags,
        kw_analysis,
        matched_skills,
        missing_skills,
        job_description,
        supported_keywords,
    )

    return {
        "section": section_key,
        "original_content": original_content,
        "rewritten_content": rewritten,
        "explanations": explanations,
        "change_tags": sorted(change_tags),
        "job_title": job_description.title if job_description else None,
        "compatibility_score": analysis.compatibility_score if analysis else None,
    }


# --- Service functions ---

def _load_owned_job_description(
    db: Session, job_description_id: uuid.UUID, user_id: uuid.UUID
) -> JobDescription:
    job_description = db.execute(
        select(JobDescription).where(
            and_(
                JobDescription.id == job_description_id,
                JobDescription.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if job_description is None:
        raise HTTPException(status_code=404, detail="Job description not found.")
    return job_description


def create_resume_rewrite(
    db: Session,
    user_id: uuid.UUID,
    resume_id: uuid.UUID,
    job_description_id: Optional[uuid.UUID],
    section: str,
    analysis_id: Optional[uuid.UUID] = None,
) -> ResumeRewrite:
    """Create a new resume rewrite record."""
    resume = db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
    ).scalar_one_or_none()
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    job_description: Optional[JobDescription] = None
    if job_description_id is not None:
        job_description = _load_owned_job_description(db, job_description_id, user_id)

    analysis: Optional[ResumeAnalysis] = None
    if analysis_id is not None:
        analysis = db.execute(
            select(ResumeAnalysis).where(
                and_(
                    ResumeAnalysis.id == analysis_id,
                    ResumeAnalysis.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if analysis is None or str(analysis.resume_id) != str(resume_id):
            raise HTTPException(status_code=404, detail="Analysis not found.")
        if job_description is None and analysis.job_description_id is not None:
            job_description = db.execute(
                select(JobDescription).where(
                    and_(
                        JobDescription.id == analysis.job_description_id,
                        JobDescription.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()

    rewrite_result = generate_rewrite(resume, job_description, section, analysis)
    resolved_job_description_id = job_description.id if job_description else None

    db_rewrite = ResumeRewrite(
        id=uuid.uuid4(),
        user_id=user_id,
        resume_id=resume_id,
        job_description_id=resolved_job_description_id,
        section=rewrite_result["section"],
        original_content=rewrite_result["original_content"],
        rewritten_content=rewrite_result["rewritten_content"],
        job_title=rewrite_result["job_title"],
        compatibility_score=rewrite_result["compatibility_score"],
        generation_metadata=json.dumps({
            "generated_deterministically": True,
            "engine": "deterministic-section-rules",
            "section": rewrite_result["section"],
            "analysis_id": str(analysis_id) if analysis_id else None,
            "change_categories": rewrite_result["change_tags"],
        }),
    )

    db.add(db_rewrite)
    db.commit()
    db.refresh(db_rewrite)

    return db_rewrite


def list_user_rewrites(db: Session, user_id: uuid.UUID) -> List[ResumeRewrite]:
    """List all rewrites for the authenticated user, newest first."""
    result = db.execute(
        select(ResumeRewrite)
        .where(ResumeRewrite.user_id == user_id)
        .order_by(ResumeRewrite.created_at.desc())
    )
    return result.scalars().unique().all()


def get_rewrite(db: Session, rewrite_id: uuid.UUID, user_id: uuid.UUID) -> Optional[ResumeRewrite]:
    """Get a specific rewrite owned by the user."""
    from uuid import UUID
    result = db.execute(
        select(ResumeRewrite).where(
            and_(ResumeRewrite.id == UUID(str(rewrite_id)), ResumeRewrite.user_id == user_id)
        )
    )
    return result.scalar_one_or_none()


def delete_rewrite(db: Session, rewrite_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """Delete a rewrite owned by the user."""
    rewrite = get_rewrite(db, rewrite_id, user_id)
    if rewrite:
        db.delete(rewrite)
        db.commit()
        return True
    return False


def get_rewrite_by_section(
    db: Session,
    user_id: uuid.UUID,
    resume_id: uuid.UUID,
    section: str,
) -> Optional[ResumeRewrite]:
    """Get the newest rewrite for a specific section."""
    from uuid import UUID
    result = db.execute(
        select(ResumeRewrite)
        .where(
            and_(
                ResumeRewrite.user_id == user_id,
                ResumeRewrite.resume_id == UUID(str(resume_id)),
                ResumeRewrite.section == section,
            )
        )
        .order_by(ResumeRewrite.created_at.desc())
        .limit(1)
    )
    return result.scalars().first()
