from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import (
    AssessmentAttempt,
    GapAnalysis,
    GithubRepository,
    JobDescription,
    RepositoryAnalysis,
    RepositoryTechnology,
    Roadmap,
    Skill,
    SkillCategory,
    UserSkill,
)
from app.schemas.gap_analysis import (
    EvidenceItem,
    ExtractedSkillEvidence,
    GapAnalysisDetail,
    GapAnalysisSummary,
    GapSkillResult,
    RecommendationItem,
)
from .skill_extraction import extract_skills_from_text

MAX_RAW_TEXT = 20000
MIN_RAW_TEXT = 20


class GapAnalysisNotFoundError(AppError):
    pass


class GapAnalysisValidationError(AppError):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean_optional(value: str | None, max_len: int) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    return value[:max_len]


def _get_owned(session: Session, user_id, analysis_id: str) -> tuple[GapAnalysis, JobDescription]:
    try:
        parsed = uuid.UUID(str(analysis_id))
    except (ValueError, TypeError):
        raise GapAnalysisNotFoundError("Analysis not found.")
    row = session.execute(
        select(GapAnalysis, JobDescription)
        .join(JobDescription, GapAnalysis.job_description_id == JobDescription.id)
        .where(GapAnalysis.id == parsed, GapAnalysis.user_id == user_id)
    ).first()
    if row is None:
        raise GapAnalysisNotFoundError("Analysis not found.")
    return row


def _assessment_evidence(session: Session, user_id, skill_ids: list[uuid.UUID]) -> dict[str, dict]:
    if not skill_ids:
        return {}
    rows = session.execute(
        select(AssessmentAttempt)
        .where(
            AssessmentAttempt.user_id == user_id,
            AssessmentAttempt.skill_id.in_(skill_ids),
            AssessmentAttempt.status == "submitted",
        )
        .order_by(AssessmentAttempt.submitted_at.desc())
    ).scalars().all()
    best: dict[str, dict] = {}
    for attempt in rows:
        key = str(attempt.skill_id)
        item = {
            "latest_score": attempt.score_percentage,
            "latest_correct": attempt.correct_answers,
            "latest_total": attempt.total_questions,
            "latest_submitted_at": attempt.submitted_at,
            "best_score": attempt.score_percentage,
            "attempt_count": 1,
        }
        if key not in best:
            best[key] = item
        else:
            best[key]["attempt_count"] += 1
            if (attempt.score_percentage or 0) > (best[key]["best_score"] or 0):
                best[key]["best_score"] = attempt.score_percentage
    return best


def _declared_skill_evidence(session: Session, user_id, skill_ids: list[uuid.UUID]) -> dict[str, dict]:
    if not skill_ids:
        return {}
    rows = session.execute(
        select(UserSkill, SkillCategory.name)
        .join(Skill, UserSkill.skill_id == Skill.id)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(UserSkill.user_id == user_id, UserSkill.skill_id.in_(skill_ids))
    ).all()
    result: dict[str, dict] = {}
    for user_skill, _category in rows:
        result[str(user_skill.skill_id)] = {
            "proficiency_level": user_skill.proficiency_level,
            "acquisition_source": user_skill.acquisition_source,
            "evidence_type": user_skill.evidence_type,
        }
    return result


def _github_evidence(session: Session, user_id, skill_ids: list[uuid.UUID]) -> dict[str, list[dict]]:
    if not skill_ids:
        return {}
    rows = session.execute(
        select(RepositoryTechnology, GithubRepository, RepositoryAnalysis)
        .join(RepositoryAnalysis, RepositoryTechnology.analysis_id == RepositoryAnalysis.id)
        .join(GithubRepository, RepositoryAnalysis.repository_id == GithubRepository.id)
        .where(
            GithubRepository.user_id == user_id,
            RepositoryTechnology.skill_id.in_(skill_ids),
        )
        .order_by(RepositoryAnalysis.analyzed_at.desc())
    ).all()
    result: dict[str, list[dict]] = {}
    for tech, repo, analysis in rows:
        key = str(tech.skill_id)
        result.setdefault(key, [])
        if len(result[key]) >= 3:
            continue
        result[key].append({
            "repository": f"{repo.github_owner}/{repo.repository_name}",
            "confidence_level": tech.confidence_level,
            "detection_source": tech.detection_source,
            "evidence_description": tech.evidence_description,
            "analyzed_at": analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
        })
    return result


def _status_and_explanation(req_type: str, declared: dict | None, assessment: dict | None, github: list[dict]) -> tuple[str, str, list[EvidenceItem], str | None]:
    evidence: list[EvidenceItem] = []
    if assessment:
        latest = assessment.get("latest_score")
        score_text = f"{latest:.0f}%" if isinstance(latest, (int, float)) else "submitted"
        evidence.append(EvidenceItem(
            kind="assessment",
            label="Assessment evidence",
            detail=f"Latest submitted score {score_text} ({assessment['latest_correct']}/{assessment['latest_total']}); {assessment['attempt_count']} submitted attempt(s).",
        ))
    if declared:
        if declared.get("evidence_type") == "assessment_verified":
            evidence.append(EvidenceItem(
                kind="declared_skill",
                label="Assessment-verified skill record",
                detail=f"Saved as {declared['proficiency_level']} ({declared['acquisition_source']}) and verified through a passed assessment.",
            ))
        else:
            evidence.append(EvidenceItem(
                kind="declared_skill",
                label="Declared skill",
                detail=f"Self-declared as {declared['proficiency_level']} ({declared['acquisition_source']}). This is not independently verified.",
            ))
    for item in github:
        evidence.append(EvidenceItem(
            kind="github_repository",
            label=f"GitHub: {item['repository']}",
            detail=f"{item['confidence_level']} evidence ({item['detection_source']}). Repository evidence is not proof of proficiency.",
        ))

    required_text = "required" if req_type == "required" else "preferred"
    if assessment:
        status = "matched"
        explanation = f"This {required_text} skill has assessment evidence. Assessment results are shown as evidence; they do not automatically change your declared proficiency."
        action = "Keep practicing and consider a harder assessment difficulty for stronger evidence."
    elif declared and github:
        status = "partial"
        explanation = f"This {required_text} skill is self-declared and also appears in GitHub repository evidence, but there is no submitted assessment result yet."
        action = "Take an assessment to verify this skill with stronger evidence."
    elif declared:
        status = "partial"
        explanation = f"This {required_text} skill is self-declared, but there is no independent assessment or repository evidence linked yet."
        action = "Take an assessment to verify this skill, or connect repository evidence where relevant."
    elif github:
        status = "partial"
        explanation = f"This {required_text} skill appears in GitHub repository evidence, but repository detection is not proof of proficiency and there is no submitted assessment result."
        action = "Take an assessment to confirm your practical level for this skill."
    else:
        status = "missing"
        explanation = f"No declared skill, assessment evidence, or GitHub repository evidence was found for this {required_text} skill."
        action = "Learn this skill first, then add it to your profile and take an assessment."
    return status, explanation, evidence, action


def evaluate_gap_skills(
    session: Session,
    user_id,
    required_items: list[dict],
    preferred_items: list[dict],
) -> list[GapSkillResult]:
    """Evaluate stored gap-analysis skill lists against current user evidence.

    Uses the exact same status rules as gap-analysis creation: matched = any
    submitted assessment evidence, partial = declared and/or GitHub evidence
    without an assessment, missing = no evidence.
    """
    paired = [(item, "required") for item in required_items] + [
        (item, "preferred") for item in preferred_items
    ]
    skill_ids = [uuid.UUID(str(item["skill_id"])) for item, _ in paired]
    declared = _declared_skill_evidence(session, user_id, skill_ids)
    assessments = _assessment_evidence(session, user_id, skill_ids)
    github = _github_evidence(session, user_id, skill_ids)
    results: list[GapSkillResult] = []
    for item, req_type in paired:
        sid = str(item["skill_id"])
        status, explanation, evidence, action = _status_and_explanation(
            req_type, declared.get(sid), assessments.get(sid), github.get(sid, [])
        )
        results.append(GapSkillResult(
            skill_id=sid,
            skill_name=item["skill_name"],
            category_name=item.get("category_name"),
            requirement_type=req_type,
            status=status,
            explanation=explanation,
            matched_text=item.get("matched_text"),
            evidence=evidence,
            recommended_action=action,
        ))
    return results


def build_recommendations(skill_results: list[GapSkillResult]) -> list[RecommendationItem]:
    """Order gaps: required-missing, required-partial, preferred-missing, preferred-partial."""
    recommendations: list[RecommendationItem] = []
    priority = 1
    for r in skill_results:
        if r.requirement_type == "required" and r.status == "missing":
            recommendations.append(RecommendationItem(priority=priority, skill_name=r.skill_name, requirement_type=r.requirement_type, reason="Required by the job description and no supporting evidence was found.", action=r.recommended_action or "Learn this skill first."))
            priority += 1
    for r in skill_results:
        if r.requirement_type == "required" and r.status == "partial":
            recommendations.append(RecommendationItem(priority=priority, skill_name=r.skill_name, requirement_type=r.requirement_type, reason="Required by the job description but evidence is only partial.", action=r.recommended_action or "Strengthen evidence for this skill."))
            priority += 1
    for r in skill_results:
        if r.requirement_type == "preferred" and r.status == "missing":
            recommendations.append(RecommendationItem(priority=priority, skill_name=r.skill_name, requirement_type=r.requirement_type, reason="Preferred by the job description; useful after required gaps are addressed.", action=r.recommended_action or "Learn after required skills."))
            priority += 1
    for r in skill_results:
        if r.requirement_type == "preferred" and r.status == "partial":
            recommendations.append(RecommendationItem(priority=priority, skill_name=r.skill_name, requirement_type=r.requirement_type, reason="Preferred by the job description with partial evidence.", action=r.recommended_action or "Strengthen evidence when possible."))
            priority += 1
    return recommendations


def create_gap_analysis(session: Session, user_id, payload) -> GapAnalysisDetail:
    raw_text = (payload.raw_text or "").strip()
    if len(raw_text) < MIN_RAW_TEXT:
        raise GapAnalysisValidationError("Job description is too short. Please provide at least 20 characters.")
    if len(raw_text) > MAX_RAW_TEXT:
        raise GapAnalysisValidationError("Job description is too long. Please keep it under 20,000 characters.")

    title = _clean_optional(payload.title, 200)
    company = _clean_optional(payload.company, 200)

    extraction = extract_skills_from_text(session, raw_text)
    required = extraction["required"]
    preferred = extraction["preferred"]
    skill_results = evaluate_gap_skills(session, user_id, required, preferred)

    matched = sum(1 for r in skill_results if r.status == "matched")
    partial = sum(1 for r in skill_results if r.status == "partial")
    missing = sum(1 for r in skill_results if r.status == "missing")

    recommendations = build_recommendations(skill_results)

    jd = JobDescription(
        user_id=user_id,
        title=title,
        company=company,
        raw_text=raw_text,
        extracted_skills={"required": required, "preferred": preferred, "unmatched_terms": extraction["unmatched_terms"]},
    )
    session.add(jd)
    session.flush()

    analysis = GapAnalysis(
        user_id=user_id,
        job_description_id=jd.id,
        results={
            "summary": {
                "required_skill_count": len(required),
                "preferred_skill_count": len(preferred),
                "matched_skill_count": matched,
                "partial_skill_count": partial,
                "missing_skill_count": missing,
            },
            "required_skills": required,
            "preferred_skills": preferred,
            "unmatched_terms": extraction["unmatched_terms"],
            "skill_results": [r.model_dump() for r in skill_results],
            "recommendations": [r.model_dump() for r in recommendations],
        },
    )
    session.add(analysis)
    session.commit()
    session.refresh(analysis)
    return get_gap_analysis(session, user_id, str(analysis.id))


def list_gap_analyses(session: Session, user_id, limit: int = 20, offset: int = 0) -> list[GapAnalysisSummary]:
    rows = session.execute(
        select(GapAnalysis, JobDescription)
        .join(JobDescription, GapAnalysis.job_description_id == JobDescription.id)
        .where(GapAnalysis.user_id == user_id)
        .order_by(GapAnalysis.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    items: list[GapAnalysisSummary] = []
    for analysis, jd in rows:
        summary = (analysis.results or {}).get("summary", {})
        items.append(GapAnalysisSummary(
            id=str(analysis.id),
            job_description_id=str(jd.id),
            title=jd.title,
            company=jd.company,
            created_at=analysis.created_at,
            required_skill_count=int(summary.get("required_skill_count", 0)),
            preferred_skill_count=int(summary.get("preferred_skill_count", 0)),
            matched_skill_count=int(summary.get("matched_skill_count", 0)),
            partial_skill_count=int(summary.get("partial_skill_count", 0)),
            missing_skill_count=int(summary.get("missing_skill_count", 0)),
        ))
    return items


def get_gap_analysis(session: Session, user_id, analysis_id: str) -> GapAnalysisDetail:
    analysis, jd = _get_owned(session, user_id, analysis_id)
    payload = analysis.results or {}
    summary = payload.get("summary", {})
    required = [ExtractedSkillEvidence(**item) for item in payload.get("required_skills", [])]
    preferred = [ExtractedSkillEvidence(**item) for item in payload.get("preferred_skills", [])]
    skill_results = [GapSkillResult(**item) for item in payload.get("skill_results", [])]
    recommendations = [RecommendationItem(**item) for item in payload.get("recommendations", [])]
    return GapAnalysisDetail(
        id=str(analysis.id),
        job_description_id=str(jd.id),
        title=jd.title,
        company=jd.company,
        raw_text=jd.raw_text,
        created_at=analysis.created_at,
        required_skill_count=int(summary.get("required_skill_count", len(required))),
        preferred_skill_count=int(summary.get("preferred_skill_count", len(preferred))),
        matched_skill_count=int(summary.get("matched_skill_count", sum(1 for r in skill_results if r.status == "matched"))),
        partial_skill_count=int(summary.get("partial_skill_count", sum(1 for r in skill_results if r.status == "partial"))),
        missing_skill_count=int(summary.get("missing_skill_count", sum(1 for r in skill_results if r.status == "missing"))),
        extracted_required_skills=required,
        extracted_preferred_skills=preferred,
        unmatched_terms=list(payload.get("unmatched_terms", [])),
        skill_results=skill_results,
        recommendations=recommendations,
        limitations=[
            "Skill extraction uses deterministic keyword/alias matching against the platform skill catalogue. It is not an advanced AI model.",
            "Only skills present in the submitted job description can be extracted.",
            "Repository evidence is not proof of individual authorship or practical proficiency.",
            "Self-declared skills are not independently verified unless supported by assessments or other evidence.",
            "Passing an assessment can add an assessment-verified skill record or verification metadata, but it never overwrites the self-declared proficiency, source, or notes of an existing skill.",
        ],
    )


def delete_gap_analysis(session: Session, user_id, analysis_id: str) -> None:
    analysis, jd = _get_owned(session, user_id, analysis_id)
    # Mirror the FK's ON DELETE SET NULL explicitly so behaviour is identical
    # on databases that do not enforce foreign keys by default (e.g. SQLite).
    session.execute(
        update(Roadmap)
        .where(Roadmap.gap_analysis_id == analysis.id)
        .values(gap_analysis_id=None)
    )
    session.delete(jd)  # cascades to gap_analyses
    session.commit()
