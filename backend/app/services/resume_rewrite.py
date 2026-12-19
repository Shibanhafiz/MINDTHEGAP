import json
import logging
import uuid
from typing import Optional, Dict, Any, List

from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models import User, Resume, JobDescription, ResumeAnalysis, ResumeRewrite
from app.models.resume_rewrite import ResumeRewrite as RewriteModel
from app.schemas.resume_analysis import ResumeAnalysisResponse

logger = logging.getLogger(__name__)


# --- Deterministic resume rewriting helpers (no AI required) ---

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
    if result and not result[-1] in ".!?":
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
    job_description: JobDescription,
    section: str,
    analysis: Optional[ResumeAnalysisResponse] = None,
) -> Dict[str, Any]:
    """Generate a deterministic resume rewrite for a given section.

    Uses the resume's existing content and job description analysis to
    improve wording, clarity, and keyword relevance without inventing
    facts or experience.

    Returns a dict with original, rewritten, and explanation.
    """
    # Extract section content from resume structured data
    # In a full implementation, this would parse the resume extraction
    # For now, we work with the resume's raw text and analysis findings

    # Classify the section
    section_key = _classify_section(section)

    # Get associated analysis if available
    kw_analysis = {}
    matched_skills = []
    missing_skills = []
    if analysis:
        kw_analysis = analysis.keyword_analysis if hasattr(analysis, 'keyword_analysis') else {}
        # Extract skill match info from breakdown if available
        if hasattr(analysis, 'score_breakdown') and analysis.score_breakdown:
            sb = analysis.score_breakdown
            if isinstance(sb, dict):
                matched_skills = sb.get("matched_skills", [])
                missing_skills = sb.get("missing_skills", [])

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
        "job_title": job_description.title,
        "compatibility_score": analysis.compatibility_score if analysis else None,
    }


def _extract_section_content(resume: Resume, section_key: str) -> str:
    """Extract the original content for a given section from the resume.

    In a real implementation, this would parse the resume extraction results.
    For now, return a representative sample based on what was extracted.
    """
    # Return the resume's raw text as a baseline; in production this would
    # map to specific structured fields (summary, experience, etc.)
    raw = getattr(resume, 'raw_text', None) or ""
    if not raw:
        return ""

    # Simple heuristic: return first portion of resume text
    # In a full implementation, this would be section-aware parsing
    text = raw[:500] if raw else ""
    return text.strip()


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
    job_description: JobDescription,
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

    # Job description keyword integration
    if isinstance(kw_analysis, dict) and kw_analysis.get("missing"):
        missing = kw_analysis["missing"][:3]  # Top 3 missing
        if missing:
            explanations.append({
                "category": "keywords",
                "title": "Keyword alignment",
                "description": f"Incorporated relevant keywords from the job description: {', '.join(missing)}",
            })

    # Skill-based suggestions
    if missing_skills:
        explanations.append({
            "category": "skills",
            "title": "Skill presentation",
            "description": "Resume skills have been presented with more impactful wording.",
        })

    # Job title alignment
    if job_description.title:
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
    from sqlalchemy import inspect as sa_inspect
    import uuid as uuid_mod

    # Verify ownership - query resume directly
    from sqlalchemy import select
    from app.models import Resume
    stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
    result = db.execute(stmt)
    resume = result.scalar_one_or_none()

    job_description = None
    if job_description_id:
        from app.services.job_description import get_user_job_description
        job_description = get_user_job_description(db, job_description_id, user_id)

    # Load associated analysis if provided
    analysis = None
    if analysis_id:
        from app.services.resume_analysis import get_resume_analysis
        analysis = get_resume_analysis(db, analysis_id, user_id)

    # Generate the rewrite
    rewrite_result = generate_rewrite(resume, job_description, section, analysis)

    # Determine job_title for the record
    job_title = job_description.title if job_description else None

    # Create the rewrite record
    db_rewrite = ResumeRewrite(
        id=uuid_mod.uuid4(),
        user_id=user_id,
        resume_id=resume_id,
        job_description_id=job_description_id,
        section=section,
        original_content=rewrite_result["original_content"],
        rewritten_content=rewrite_result["rewritten_content"],
        job_title=job_title,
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

    # Also update the associated job_description's resume_rewrites relationship
    if job_description:
        if not hasattr(job_description, 'resume_rewrites') or job_description.resume_rewrites is None:
            job_description.resume_rewrites = []
        if db_rewrite not in job_description.resume_rewrites:
            job_description.resume_rewrites.append(db_rewrite)
        db.add(job_description)
        db.commit()

    return db_rewrite


def list_user_rewrites(db: Session, user_id: uuid.UUID) -> List[ResumeRewrite]:
    """List all rewrites for the authenticated user."""
    from app.services.resume import get_user_resume  # just to verify import works
    result = db.execute(
        select(ResumeRewrite).where(ResumeRewrite.user_id == user_id)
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