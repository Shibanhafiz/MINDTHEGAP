"""Deterministic collection of per-skill evidence for a learner.

Evidence kinds stay separate so callers never present a self-declared skill as
assessment-verified, and never treat repository detection as proof of level.
"""
from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    AssessmentAttempt,
    GithubRepository,
    RepositoryAnalysis,
    RepositoryTechnology,
    UserSkill,
)
from app.services.assessments import is_passing_score

ASSESSMENT_VERIFIED = "assessment_verified"
DECLARED = "declared"
GITHUB_DETECTED = "github_detected"

@dataclass
class SkillEvidence:
    assessment_verified: bool = False
    declared: bool = False
    github_detected: bool = False

    def kinds(self) -> list[str]:
        values = []
        if self.assessment_verified:
            values.append(ASSESSMENT_VERIFIED)
        if self.declared:
            values.append(DECLARED)
        if self.github_detected:
            values.append(GITHUB_DETECTED)
        return values

    def has_any(self) -> bool:
        return self.assessment_verified or self.declared or self.github_detected


def collect_skill_evidence(
    session: Session,
    user_id,
    skill_ids: list[UUID] | None = None,
) -> dict[str, SkillEvidence]:
    """Return evidence keyed by string skill id, scoped strictly to user_id."""
    wanted = [str(skill_id) for skill_id in skill_ids] if skill_ids is not None else None
    evidence: dict[str, SkillEvidence] = {}

    def entry(skill_id) -> SkillEvidence:
        return evidence.setdefault(str(skill_id), SkillEvidence())

    attempt_stmt = select(
        AssessmentAttempt.skill_id, AssessmentAttempt.score_percentage
    ).where(
        AssessmentAttempt.user_id == user_id,
        AssessmentAttempt.status == "submitted",
    )
    if skill_ids is not None:
        attempt_stmt = attempt_stmt.where(AssessmentAttempt.skill_id.in_(skill_ids))
    for skill_id, score in session.execute(attempt_stmt).all():
        if is_passing_score(score):
            entry(skill_id).assessment_verified = True

    profile_stmt = select(UserSkill.skill_id, UserSkill.evidence_type).where(
        UserSkill.user_id == user_id
    )
    if skill_ids is not None:
        profile_stmt = profile_stmt.where(UserSkill.skill_id.in_(skill_ids))
    for skill_id, evidence_type in session.execute(profile_stmt).all():
        item = entry(skill_id)
        if evidence_type == "assessment_verified":
            item.assessment_verified = True
        elif evidence_type == "repository_detected":
            item.github_detected = True
        else:
            item.declared = True

    github_stmt = (
        select(RepositoryTechnology.skill_id)
        .join(
            RepositoryAnalysis,
            RepositoryTechnology.analysis_id == RepositoryAnalysis.id,
        )
        .join(GithubRepository, RepositoryAnalysis.repository_id == GithubRepository.id)
        .where(GithubRepository.user_id == user_id)
    )
    if skill_ids is not None:
        github_stmt = github_stmt.where(RepositoryTechnology.skill_id.in_(skill_ids))
    for (skill_id,) in session.execute(github_stmt.distinct()).all():
        entry(skill_id).github_detected = True

    if wanted is not None:
        # Keep only requested keys.
        evidence = {key: value for key, value in evidence.items() if key in set(wanted)}
    return evidence


__all__ = [
    "ASSESSMENT_VERIFIED",
    "DECLARED",
    "GITHUB_DETECTED",
    "SkillEvidence",
    "collect_skill_evidence",
]
