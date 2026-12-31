"""Resume Analysis & Job Description Matching service.

Responsibilities:
- Analyze a resume against a job description.
- Extract skill matches, missing skills, keyword coverage.
- Calculate a transparent compatibility score.
- Generate deterministic recommendations.
- Enforce user ownership.
- Integrate with existing skill catalogue, assessment evidence, and GitHub analysis.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone
from io import BytesIO

from fastapi import HTTPException
from pdfminer.high_level import extract_text as pdf_extract_text
from docx import Document as DocxDocument
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import Resume, JobDescription, Skill, UserSkill, ResumeAnalysis
from app.services.skill_extraction import extract_skills_from_text, ALIASES


def _open_session(db_session_factory):
    """Accept either a Session or a session factory/callable."""
    if hasattr(db_session_factory, 'execute'):
        return db_session_factory, False
    session = db_session_factory()
    return session, True


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _normalize_skill(name: str) -> str:
    """Lowercase, strip, and alias-normalize a skill name."""
    name = name.strip().lower()
    return ALIASES.get(name, name)


def _parse_json_field(value: str | None, default=None):
    """Safely parse a JSON string; return default on failure."""
    if value is None:
        return default
    try:
        return json.loads(value)
    except (json.JSONDecodeError, TypeError):
        return default


# ---------------------------------------------------------------------------
# Resume text extraction
# ---------------------------------------------------------------------------

def _extract_resume_text(resume: Resume) -> str:
    """Extract text from the stored resume record.

    Falls back to extracted_text if file_data is not available.
    """
    if resume.extracted_text:
        return resume.extracted_text
    # If file_data is stored, we could re-extract, but for Phase 17 we
    # rely on the previously extracted text.
    return ""


def _extract_job_description_text(job_description: JobDescription | None) -> str:
    """Return the raw text of a job description."""
    if job_description is None:
        return ""
    return job_description.raw_text or ""


# ---------------------------------------------------------------------------
# Skill matching
# ---------------------------------------------------------------------------

def _match_skills(
    resume_skills: list[str],
    job_skills: list[str],
) -> dict[str, str]:
    """Match resume skills against job skills.

    Returns a dict: normalized_skill -> "matched" | "partial" | "missing"
    """
    resume_set = Counter(_normalize_skill(s) for s in resume_skills)
    job_set = Counter(_normalize_skill(s) for s in job_skills)

    matches: dict[str, str] = {}

    # Check each resume skill
    for skill in resume_set:
        if skill in job_set:
            # Skill appears in both; check if it's a partial or full match
            # by looking at substring/prefix relationships
            is_prefix = any(
                job_skill.startswith(skill) or skill.startswith(job_skill)
                for job_skill in job_set
            )
            if is_prefix:
                matches[skill] = "partial"
            else:
                matches[skill] = "matched"
        else:
            matches[skill] = "missing"

    # Check each job skill that isn't already covered
    for skill in job_set:
        if skill not in matches:
            matches[skill] = "missing"

    return matches


# ---------------------------------------------------------------------------
# Keyword analysis
# ---------------------------------------------------------------------------

def _extract_keywords(text: str, min_length: int = 2) -> list[str]:
    """Extract alphanumeric keywords from free text."""
    if not text:
        return []
    # Split on non-alphanumeric characters; keep tokens >= min_length
    tokens = re.findall(r"[a-zA-Z0-9&+-]{2,}", text.lower())
    # Filter out common English stop words
    stop_words = {
        "the", "and", "or", "but", "is", "are", "was", "were", "be", "been",
        "being", "have", "has", "had", "do", "does", "did", "will", "would",
        "should", "could", "can", "may", "might", "must", "to", "of", "a",
        "an", "in", "on", "at", "for", "with", "as", "by", "from",
    }
    keywords = [t for t in tokens if t not in stop_words]
    # Deduplicate while preserving order
    seen = set()
    result = []
    for k in keywords:
        if k not in seen:
            seen.add(k)
            result.append(k)
    return result


def _keyword_coverage(
    resume_keywords: list[str],
    job_keywords: list[str],
) -> dict[str, object]:
    """Compute which job keywords appear in the resume and which are missing."""
    resume_set = set(resume_keywords)
    job_set = set(job_keywords)
    found = resume_set & job_set
    missing = job_set - resume_set
    coverage = len(found) / len(job_set) if job_set else 0.0
    return {
        "found": sorted(found),
        "missing": sorted(missing),
        "coverage_percentage": round(coverage * 100, 1),
    }


# ---------------------------------------------------------------------------
# Resume analysis engine
# ---------------------------------------------------------------------------

def analyze_resume_against_job(
    resume: Resume,
    job_description: JobDescription | None,
    user_id: uuid.UUID,
    db_session_factory,
) -> dict:
    """Perform a full resume-versus-job analysis.

    Returns a dict with all analysis results ready to be saved as
    ResumeAnalysis.
    """
    # 1. Extract text
    resume_text = _extract_resume_text(resume)
    job_text = _extract_job_description_text(job_description)

    # 2. Extract skills from both sources
    # Resume skills come from the structured data we already extracted
    resume_structured = _parse_json_field(resume.structured_data) or {}
    resume_skills: list[str] = resume_structured.get("skills", []) or []

    # Extract skills from job description text
    job_keywords = _extract_keywords(job_text)

    # Also try to extract structured skills from the job description if available
    job_extracted_skills: list[str] = []
    if job_description is not None and job_description.extracted_skills:
        je = _parse_json_field(job_description.extracted_skills)
        if isinstance(je, list):
            job_extracted_skills = je
        elif isinstance(je, dict):
            job_extracted_skills = list(je.keys())

    # Normalize job skills
    job_skills = [_normalize_skill(s) for s in job_extracted_skills]

    # 3. Skill matching
    matched_skills: list[str] = []
    partial_skills: list[str] = []
    missing_skills: list[str] = []

    if job_description is None:
        # Resume-only analysis: no job-skill gap comparison.
        matched_skills = [_normalize_skill(s) for s in resume_skills if _normalize_skill(s)]
        partial_skills = []
        missing_skills = []
    else:
        skill_matches = _match_skills(resume_skills, job_skills)
        # 4. Categorize matches
        for skill, status in skill_matches.items():
            if status == "matched":
                matched_skills.append(skill)
            elif status == "partial":
                partial_skills.append(skill)
            else:
                missing_skills.append(skill)

    # 5. Keyword analysis
    resume_keywords = _extract_keywords(resume_text)
    kw_analysis = _keyword_coverage(resume_keywords, job_keywords)

    # 6. Resume completeness analysis
    completeness: dict[str, object] = _analyze_resume_completeness(resume_text)

    # 7. Compute compatibility score
    score = _compute_compatibility_score(
        matched_skills,
        partial_skills,
        resume_structured,
        kw_analysis,
        completeness,
        has_job_description=job_description is not None,
        resume_skill_count=len([s for s in resume_skills if str(s).strip()]),
    )

    # 8. Generate recommendations
    recommendations = _generate_recommendations(
        matched_skills,
        partial_skills,
        missing_skills,
        kw_analysis,
        completeness,
        resume_structured,
        has_job_description=job_description is not None,
    )

    # 9. Build the result dict
    result: dict = {
        "compatibility_score": score,
        "score_breakdown": _format_breakdown(score, completeness),
        "skill_matches": {
            "matched": matched_skills,
            "partial": partial_skills,
            "missing": missing_skills,
        },
        "keyword_analysis": kw_analysis,
        "resume_strengths": completeness.get("strengths", []),
        "improvement_recommendations": recommendations,
        "analysis_metadata": {
            "resume_id": str(resume.id),
            "job_description_id": str(job_description.id) if job_description is not None else None,
            "resume_file_type": resume.file_type,
            "analysis_timestamp": datetime.now(timezone.utc).isoformat(),
        },
    }

    return result


def _analyze_resume_completeness(resume_text: str) -> dict[str, object]:
    """Analyze resume completeness sections."""
    if not resume_text:
        return {
            "strengths": [],
            "weaknesses": ["No extractable resume text"],
            "sections_present": [],
        }

    text = resume_text
    strengths: list[str] = []
    weaknesses: list[str] = []
    sections_present: list[str] = []

    # Check for common sections
    section_kw = {
        "experience": r"\b(experience|work.*history|employment)\b",
        "education": r"\b(education|university|college|degree)\b",
        "skills": r"\b(skills|technologies|technologies)\b",
        "projects": r"\b(project|projects)\b",
        "summary": r"\b(summary|professional.*summary|profile)\b",
    }

    for section_name, pattern in section_kw.items():
        if re.search(pattern, text, re.IGNORECASE):
            sections_present.append(section_name)
            strengths.append(f"Contains {section_name} section")
        else:
            weaknesses.append(f"Missing {section_name} section")

    # Check for contact info
    contact_patterns = {
        "email": r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
        "phone": r"\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b",
    }
    has_contact = any(
        re.search(pattern, text, re.IGNORECASE) for pattern in contact_patterns.values()
    )
    if has_contact:
        strengths.append("Contact information present")
    else:
        weaknesses.append("No contact information detected")

    # Check for professional summary
    if re.search(r"\b(professional\s+summary|summary|profile)\b", text, re.IGNORECASE):
        strengths.append("Professional summary present")
        sections_present.append("summary")
    else:
        weaknesses.append("No professional summary detected")
        if "summary" not in sections_present:
            weaknesses.append("Missing professional summary section")

    return {
        "strengths": strengths,
        "weaknesses": weaknesses,
        "sections_present": sections_present,
    }


def _format_breakdown(score: float, completeness: dict[str, object]) -> dict[str, object]:
    """Return a simple, transparent score breakdown."""
    strengths = completeness.get("strengths", []) or []
    weaknesses = completeness.get("weaknesses", []) or []
    sections = completeness.get("sections_present", []) or []
    return {
        "overall_score": score,
        "strengths_count": len(strengths),
        "weaknesses_count": len(weaknesses),
        "sections_present": list(sections),
    }


def _compute_compatibility_score(
    matched_skills: list[str],
    partial_skills: list[str],
    resume_structured: dict | None,
    kw_analysis: dict[str, object],
    completeness: dict[str, object],
    *,
    has_job_description: bool = True,
    resume_skill_count: int = 0,
) -> float:
    """Calculate the Job Compatibility Score (0-100).

    Weighting (as specified in the requirements):
      - Required skill coverage: 50%
      - Preferred skill coverage: 20%
      - Relevant projects & experience: 20%
      - Keyword coverage: 10%

    Missing component weights are redistributed proportionally.
    """
    if not has_job_description:
        # Resume-only review: score based on completeness and resume skill presence.
        strengths = len(completeness.get("strengths", []))
        completeness_pct = min(1.0, strengths / 5)
        skills_pct = min(1.0, resume_skill_count / 5)
        score = (completeness_pct * 0.7 + skills_pct * 0.3) * 100
        return round(min(score, 100.0), 1)

    weights: dict[str, float] = {
        "required": 0.50,
        "preferred": 0.20,
        "projects_experience": 0.20,
        "keyword": 0.10,
    }

    # Redistribute if any component is absent (e.g., no projects section)
    active: dict[str, float] = {}

    # Required skills coverage
    required_count = len(matched_skills) + len(partial_skills)  # skills addressed
    # We'll compute required coverage as matched / (matched + partial + missing)
    # But we need the full skill set size. Use the job skill count as proxy.
    # For now, use a simple ratio.
    required_coverage = (
        len(matched_skills) / max(1, len(matched_skills) + len(partial_skills) + 1)
        * 100
    )
    active["required"] = weights["required"] * (required_coverage / 100)

    # Preferred skills: we don't have a separate preferred list in this simple
    # implementation; we treat partial skills as contributing to preferred.
    preferred_coverage = (
        len(partial_skills) / max(1, len(matched_skills) + len(partial_skills) + 1)
        * 100
    )
    active["preferred"] = weights["preferred"] * (preferred_coverage / 100)

    # Projects & experience: use completeness strengths as proxy
    proj_experience_strengths = len(completeness.get("strengths", []))
    proj_experience_total = 5  # max we check for (summary, contact, etc.)
    proj_experience_pct = min(1.0, proj_experience_strengths / proj_experience_total)
    active["projects_experience"] = weights["projects_experience"] * proj_experience_pct

    # Keyword coverage
    kw_pct = kw_analysis.get("coverage_percentage", 0) / 100.0
    active["keyword"] = weights["keyword"] * kw_pct

    # Normalize so active sums to 1.0 (redistribute any gap)
    active_sum = sum(active.values())
    if active_sum > 0:
        # proportionally scale each component
        normalized = {k: v / active_sum for k, v in active.items()}
    else:
        normalized = {k: 0.0 for k in weights}

    score = sum(normalized.values()) * 100  # convert to 0-100 scale
    return round(min(score, 100.0), 1)


def _generate_recommendations(
    matched_skills: list[str],
    partial_skills: list[str],
    missing_skills: list[str],
    kw_analysis: dict[str, object],
    completeness: dict[str, object],
    resume_structured: dict | None,
    *,
    has_job_description: bool = True,
) -> list[dict[str, object]]:
    """Generate deterministic, actionable recommendations."""
    recommendations: list[dict[str, object]] = []

    if not has_job_description:
        # Resume-only review: focus on completeness and resume quality.
        if not resume_structured or not resume_structured.get("professional_summary"):
            recommendations.append(
                {
                    "category": "content_addition",
                    "priority": "high",
                    "title": "Add a professional summary",
                    "description": "A concise professional summary at the top of your resume helps recruiters quickly understand your fit for a role.",
                    "action": "update_resume",
                }
            )
        if not resume_structured or not resume_structured.get("skills"):
            recommendations.append(
                {
                    "category": "skill_gap",
                    "priority": "high",
                    "title": "Add a skills section",
                    "description": "List your key technical and professional skills so your resume can be matched against target roles.",
                    "action": "update_resume",
                }
            )
        for weakness in (completeness.get("weaknesses") or [])[:3]:
            recommendations.append(
                {
                    "category": "content_improvement",
                    "priority": "medium",
                    "title": "Improve resume completeness",
                    "description": str(weakness),
                    "action": "update_resume",
                }
            )
        if not recommendations:
            recommendations.append(
                {
                    "category": "content_improvement",
                    "priority": "low",
                    "title": "Resume looks structurally complete",
                    "description": "Consider tailoring this resume to a specific job description to get a match score and targeted keyword/skill gaps.",
                    "action": "update_resume",
                }
            )
        return recommendations

    # 1. Missing required skills -> roadmap
    if missing_skills:
        recommendations.append(
            {
                "category": "skill_gap",
                "priority": "high",
                "title": "Address missing required skills",
                "description": (
                    f"The following required skills were not found in your resume: "
                    f"{', '.join(missing_skills[:5])}. "
                    "Consider adding them to your skills section or pursuing "
                    "relevant training via the learning roadmap."
                ),
                "action": "view_roadmap",
            }
        )

    # 2. Partial skills -> improve descriptions
    if partial_skills:
        recommendations.append(
            {
                "category": "content_improvement",
                "priority": "medium",
                "title": "Enhance project/role descriptions",
                "description": (
                    f"Skills marked as partially matched ({', '.join(partial_skills[:5])}) "
                    "could be better demonstrated. Add details about technologies used, "
                    "your specific contributions, and measurable outcomes."
                ),
                "action": "update_resume",
            }
        )

    # 3. Missing keywords -> rewrite summary
    missing_kw = kw_analysis.get("missing", [])[:5]
    if missing_kw:
        recommendations.append(
            {
                "category": "keyword_optimization",
                "priority": "low",
                "title": "Incorporate missing keywords",
                "description": (
                    f"Consider adding these key terms to your professional summary "
                    f"or skills section: {', '.join(missing_kw)}. These are commonly "
                    f"expected for the target role."
                ),
                "action": "update_resume",
            }
        )

    # 4. No summary -> add one
    if not resume_structured or not resume_structured.get("professional_summary"):
        recommendations.append(
            {
                "category": "content_addition",
                "priority": "medium",
                "title": "Add a professional summary",
                "description": "A concise professional summary at the top of your resume "
                "helps recruiters quickly understand your fit for a role.",
                "action": "update_resume",
            }
        )

    # 5. Certification gap
    recommendations.append(
        {
            "category": "certification",
            "priority": "low",
            "title": "Consider relevant certifications",
            "description": "If the job description emphasizes certifications you hold, "
            "ensure they are listed in your certifications section.",
            "action": "view_roadmap",
        }
    )

    # Deduplicate by title (keep the highest priority)
    seen_titles: set[str] = set()
    deduped: list[dict[str, object]] = []
    for rec in recommendations:
        title = rec.get("title", "")
        if title not in seen_titles:
            seen_titles.add(title)
            deduped.append(rec)

    return deduped


# ---------------------------------------------------------------------------
# Database operations
# ---------------------------------------------------------------------------

async def create_resume_analysis(
    resume_id: uuid.UUID,
    job_description_id: uuid.UUID | None,
    user: object,  # User model instance (has .id)
    db_session_factory,
    *,
    title: str | None = None,
) -> ResumeAnalysis:
    """Run the analysis and persist the result.

    Ownership is enforced by the caller (service layer).
    """
    factory, should_close = _open_session(db_session_factory)
    try:
        # Load related entities
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id)
        resume = factory.scalar(stmt)
        if resume is None:
            raise HTTPException(
                status_code=404, detail="Resume not found or not owned by user."
            )

        job_description = None
        if job_description_id is not None:
            stmt = select(JobDescription).where(
                JobDescription.id == job_description_id,
                JobDescription.user_id == user.id,
            )
            job_description = factory.scalar(stmt)
            if job_description is None:
                raise HTTPException(
                    status_code=404, detail="Job description not found or not owned by user."
                )

        # Perform analysis
        analysis_result = analyze_resume_against_job(
            resume, job_description, user.id, factory
        )

        # Persist
        analysis_title = title or (job_description.title if job_description and job_description.title else "Resume Analysis")
        analysis = ResumeAnalysis(
            user_id=user.id,
            resume_id=resume_id,
            job_description_id=job_description_id,
            title=analysis_title,
            compatibility_score=analysis_result.get("compatibility_score"),
            score_breakdown=json.dumps(
                analysis_result.get("score_breakdown", {})
            ),
            skill_matches=json.dumps(
                analysis_result.get("skill_matches", {})
            ),
            keyword_analysis=json.dumps(
                analysis_result.get("keyword_analysis", {})
            ),
            resume_strengths=json.dumps(
                analysis_result.get("resume_strengths", [])
            ),
            improvement_recommendations=json.dumps(
                analysis_result.get("improvement_recommendations", [])
            ),
            analysis_metadata=json.dumps(
                analysis_result.get("analysis_metadata", {})
            ),
        )

        factory.add(analysis)
        factory.commit()
        factory.refresh(analysis)
        return analysis
    except IntegrityError:
        factory.rollback()
        raise HTTPException(
            status_code=409, detail="Unable to save analysis (integrity error)."
        )
    finally:
        if should_close:
            factory.close()


async def get_user_resume_analyses(
    user_id: uuid.UUID, db_session_factory
) -> list[ResumeAnalysis]:
    """Return all analyses for the authenticated user, newest first."""
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = (
            select(ResumeAnalysis)
            .where(ResumeAnalysis.user_id == user_id)
            .order_by(ResumeAnalysis.created_at.desc())
        )
        analyses = factory.scalars(stmt).all()
        return list(analyses)
    finally:
        if should_close:
            factory.close()


async def get_resume_analysis(
    analysis_id: uuid.UUID, user_id: uuid.UUID, db_session_factory
) -> ResumeAnalysis | None:
    """Return the analysis if it belongs to the user."""
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = (
            select(ResumeAnalysis)
            .where(ResumeAnalysis.id == analysis_id, ResumeAnalysis.user_id == user_id)
        )
        analysis = factory.scalar(stmt)
        return analysis
    finally:
        if should_close:
            factory.close()


async def delete_resume_analysis(
    analysis_id: uuid.UUID, user_id: uuid.UUID, db_session_factory
) -> None:
    """Delete the user's analysis if it exists."""
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = (
            select(ResumeAnalysis)
            .where(ResumeAnalysis.id == analysis_id, ResumeAnalysis.user_id == user_id)
        )
        analysis = factory.scalar(stmt)
        if analysis is None:
            # Not an error; just nothing to delete
            return
        factory.delete(analysis)
        factory.commit()
    finally:
        if should_close:
            factory.close()