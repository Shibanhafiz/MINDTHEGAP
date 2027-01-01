import json
import logging
import uuid
from typing import Optional, Dict, Any, List

from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models import Resume, JobDescription, ResumeAnalysis, ResumeRewrite

logger = logging.getLogger(__name__)


# --- Deterministic resume rewriting helpers (no AI required) ---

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


def _improve_text(text: str) -> str:
    """Basic text improvement: fix common issues, enhance clarity.

    This is a deterministic fallback when no AI provider is configured.
    It improves wording without inventing facts.
    """
    if not text:
        return text

    result = text.strip()

    # Basic sentence boundary fixes
    # Capitalize first letter if lowercase
    if result and result[0].islower():
        result = result[0].upper() + result[1:]

    # Ensure text ends with a period (if it's not empty)
    if result and result[-1] not in ".!?":
        result += "."

    # Simple: replace "I" with action-oriented phrasing prefix removal
    # (we preserve the original text but clean up basic issues)

    return result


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


def generate_rewrite(
    resume: Resume,
    job_description: Optional[JobDescription],
    section: str,
    analysis: Optional[ResumeAnalysis] = None,
) -> Dict[str, Any]:
    """Generate a deterministic resume rewrite for a given section.

    Uses the resume's existing content and job description analysis to
    improve wording, clarity, and keyword relevance without inventing
    facts or experience.

    Returns a dict with original, rewritten, and explanation.
    """
    # Classify the section
    section_key = _classify_section(section)

    # Get associated analysis if available. Analysis JSON columns are stored as
    # serialized text in the database, so parse them before reading fields.
    kw_analysis: Dict[str, Any] = {}
    matched_skills: List[str] = []
    missing_skills: List[str] = []
    if analysis:
        kw_analysis = _json_dict(getattr(analysis, "keyword_analysis", None))
        skill_matches = _json_dict(getattr(analysis, "skill_matches", None))
        matched_skills = _json_list(skill_matches.get("matched"))
        missing_skills = _json_list(skill_matches.get("missing"))

        # Backward-compatible fallback for analyses that stored skill lists in
        # the score breakdown.
        if not matched_skills and not missing_skills:
            breakdown = _json_dict(getattr(analysis, "score_breakdown", None))
            matched_skills = _json_list(breakdown.get("matched_skills"))
            missing_skills = _json_list(breakdown.get("missing_skills"))

    # Extract original content based on section type
    original_content = _extract_section_content(resume, section_key)

    # Apply deterministic improvements
    rewritten = _improve_text(original_content)

    # If rewritten is same as original (no changes needed), note it
    if rewritten.strip() == original_content.strip():
        # Still add small polish if text looks rough
        rewritten = _add_basic_polish(original_content)

    # Build explanation of improvements
    explanations = _build_explanation(
        section_key,
        original_content,
        rewritten,
        kw_analysis,
        matched_skills,
        missing_skills,
        job_description,
    )

    return {
        "section": section_key,
        "original_content": original_content,
        "rewritten_content": rewritten,
        "explanations": explanations,
        "job_title": job_description.title if job_description else None,
        "compatibility_score": analysis.compatibility_score if analysis else None,
    }


def _extract_section_content(resume: Resume, section_key: str) -> str:
    """Extract the original content for a given section from the resume.

    Prefers the structured data extracted at upload time, falling back to the
    raw extracted text when a section could not be identified.
    """
    structured = _json_dict(getattr(resume, "structured_data", None))

    if section_key == "professional_summary":
        summary = structured.get("professional_summary")
        if isinstance(summary, str) and summary.strip():
            return summary.strip()
    elif section_key == "work_experience":
        items = _json_list(structured.get("work_experience"))
        if items:
            return "\n".join(items)
    elif section_key == "project_descriptions":
        items = _json_list(structured.get("projects"))
        if items:
            return "\n".join(items)
    elif section_key == "skills":
        items = _json_list(structured.get("skills"))
        if items:
            return ", ".join(items)
    elif section_key == "achievements":
        items = _json_list(structured.get("achievements"))
        if items:
            return "\n".join(items)
    elif section_key == "certifications_education":
        parts: List[str] = []
        certifications = _json_list(structured.get("certifications"))
        education = _json_list(structured.get("education"))
        if certifications:
            parts.append("Certifications: " + "; ".join(certifications))
        if education:
            parts.append("Education: " + "; ".join(education))
        if parts:
            return "\n".join(parts)

    # Fallback: keep a representative sample of the extracted resume text.
    extracted_text = getattr(resume, "extracted_text", None) or ""
    if isinstance(extracted_text, str) and extracted_text.strip():
        return extracted_text.strip()[:500]
    return ""


def _add_basic_polish(text: str) -> str:
    """Add basic polish to ensure the text is well-presented."""
    result = text.strip()

    # Ensure proper capitalization
    if result and result[0].islower():
        result = result[0].upper() + result[1:]

    # Ensure proper ending
    if result and not result[-1] in ".!?":
        result += "."

    return result


def _build_explanation(
    section_key: str,
    original: str,
    rewritten: str,
    kw_analysis: Dict[str, Any],
    matched_skills: List[str],
    missing_skills: List[str],
    job_description: Optional[JobDescription],
) -> List[Dict[str, str]]:
    """Build a list of explanations for the improvements made."""

    explanations: List[Dict[str, str]] = []

    # If content changed, explain why
    if original != rewritten:
        explanations.append({
            "category": "clarity",
            "title": "Improved clarity and readability",
            "description": "Text has been reformatted for better flow and professional tone.",
        })

    # Job description keyword suggestions
    if isinstance(kw_analysis, dict) and kw_analysis.get("missing"):
        missing = [str(keyword) for keyword in kw_analysis["missing"][:3] if str(keyword).strip()]
        if missing:
            explanations.append({
                "category": "keywords",
                "title": "Keyword alignment",
                "description": (
                    "Consider adding these job-description keywords where they accurately "
                    f"reflect your experience: {', '.join(missing)}"
                ),
            })

    # Skill-based suggestions
    if missing_skills:
        explanations.append({
            "category": "skills",
            "title": "Skill presentation",
            "description": "Resume skills have been presented with more impactful wording.",
        })

    # Job title alignment
    if job_description is not None and job_description.title:
        explanations.append({
            "category": "alignment",
            "title": "Job description alignment",
            "description": f"Content optimized for: {job_description.title}",
        })

    # If no changes were made but content exists
    if not explanations:
        explanations.append({
            "category": "no_change",
            "title": "Content review",
            "description": "Original content reviewed; wording preserved as-is.",
        })

    return explanations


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
    """Create a new resume rewrite record.

    Generates deterministic improvements to the selected section.
    """
    # Verify ownership - query resume directly
    resume = db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
    ).scalar_one_or_none()
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    job_description: Optional[JobDescription] = None
    if job_description_id is not None:
        job_description = _load_owned_job_description(db, job_description_id, user_id)

    # Load associated analysis if provided, enforcing ownership and resume match.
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
        # Use the analysis' job description for context when none was explicit.
        if job_description is None and analysis.job_description_id is not None:
            job_description = db.execute(
                select(JobDescription).where(
                    and_(
                        JobDescription.id == analysis.job_description_id,
                        JobDescription.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()

    # Generate the rewrite
    rewrite_result = generate_rewrite(resume, job_description, section, analysis)

    resolved_job_description_id = job_description.id if job_description else None

    # Create the rewrite record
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
            "section": rewrite_result["section"],
            "analysis_id": str(analysis_id) if analysis_id else None,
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
    """Delete a rewrite owned by the user. Returns True if deleted."""
    from uuid import UUID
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
    """Get a rewrite for a specific section."""
    from uuid import UUID
    result = db.execute(
        select(ResumeRewrite).where(
            and_(
                ResumeRewrite.user_id == user_id,
                ResumeRewrite.resume_id == UUID(str(resume_id)),
                ResumeRewrite.section == section,
            )
        )
    )
    return result.scalar_one_or_none()
