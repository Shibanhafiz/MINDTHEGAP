from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import String, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Opportunity, Skill
from app.schemas.opportunity import (
    MatchedSkill,
    OpportunityRelevance,
    OpportunityResponse,
)
from app.services.evidence import (
    ASSESSMENT_VERIFIED,
    DECLARED,
    GITHUB_DETECTED,
    collect_skill_evidence,
)
from app.services.skill_extraction import ALIASES


class OpportunityNotFoundError(AppError):
    pass


def _now():
    return datetime.now(timezone.utc)


def _norm(name: str) -> str:
    return " ".join(name.strip().lower().split())


def _catalogue_lookup(session: Session) -> dict[str, UUID]:
    lookup: dict[str, UUID] = {}
    for skill_id, normalized_name in session.execute(
        select(Skill.id, Skill.normalized_name)
    ).all():
        lookup[_norm(normalized_name)] = skill_id
    for alias, target in ALIASES.items():
        target_id = lookup.get(_norm(target))
        if target_id is not None:
            lookup.setdefault(_norm(alias), target_id)
    return lookup


def _clean_names(values: list[str] | None) -> list[str]:
    return [name for name in (values or []) if isinstance(name, str) and name.strip()]


def _classify(
    names: list[str],
    lookup: dict[str, UUID],
    evidence: dict,
) -> tuple[list[MatchedSkill], list[str]]:
    matched: list[MatchedSkill] = []
    missing: list[str] = []
    for name in names:
        skill_id = lookup.get(_norm(name))
        item = evidence.get(str(skill_id)) if skill_id is not None else None
        kinds = item.kinds() if item is not None else []
        if kinds:
            matched.append(MatchedSkill(skill_name=name, evidence=kinds))
        else:
            missing.append(name)
    return matched, missing


def compute_relevance(
    *,
    required: list[str] | None,
    preferred: list[str] | None,
    lookup: dict[str, UUID],
    evidence: dict,
) -> OpportunityRelevance:
    required_names = _clean_names(required)
    preferred_names = _clean_names(preferred)
    matched_required, missing_required = _classify(required_names, lookup, evidence)
    matched_preferred, missing_preferred = _classify(preferred_names, lookup, evidence)

    if required_names:
        score = int(round(len(matched_required) / len(required_names) * 100))
        if score >= 70:
            level = "strong"
        elif score >= 40:
            level = "moderate"
        else:
            level = "limited"
    else:
        score = None
        level = "unscored"

    if not required_names:
        summary = "No required skills are listed for this opportunity."
        if preferred_names:
            summary += (
                f" Preferred skills with evidence on your profile: "
                f"{len(matched_preferred)} of {len(preferred_names)}."
            )
    elif not matched_required:
        summary = (
            f"No required-skill evidence on your profile yet "
            f"(0 of {len(required_names)} matched)."
        )
    else:
        verified = sum(
            1 for item in matched_required if ASSESSMENT_VERIFIED in item.evidence
        )
        declared_only = sum(
            1
            for item in matched_required
            if DECLARED in item.evidence and ASSESSMENT_VERIFIED not in item.evidence
        )
        github_only = sum(
            1
            for item in matched_required
            if GITHUB_DETECTED in item.evidence
            and ASSESSMENT_VERIFIED not in item.evidence
            and DECLARED not in item.evidence
        )
        summary = (
            f"Matches {len(matched_required)} of {len(required_names)} required skills "
            f"({verified} assessment-verified, {declared_only} self-declared only, "
            f"{github_only} GitHub-detected only)."
        )

    return OpportunityRelevance(
        level=level,
        match_score=score,
        matched_required=matched_required,
        missing_required=missing_required,
        matched_preferred=matched_preferred,
        missing_preferred=missing_preferred,
        summary=summary,
    )


def _relevance_map(
    session: Session, user_id, opportunities: list[Opportunity]
) -> dict[UUID, OpportunityRelevance]:
    if not opportunities:
        return {}
    lookup = _catalogue_lookup(session)
    evidence = collect_skill_evidence(session, user_id)
    return {
        opp.id: compute_relevance(
            required=opp.skills_required,
            preferred=opp.preferred_skills,
            lookup=lookup,
            evidence=evidence,
        )
        for opp in opportunities
    }


def _serialize(
    opp: Opportunity, relevance: OpportunityRelevance | None = None
) -> OpportunityResponse:
    return OpportunityResponse.model_validate(opp).model_copy(
        update={"relevance": relevance}
    )


def create_opportunity(session: Session, *, created_by: UUID, payload) -> Opportunity:
    data = payload.model_dump()
    if data.get("application_url") == "":
        data["application_url"] = None
    opp = Opportunity(**data, created_by=created_by)
    session.add(opp)
    session.commit()
    session.refresh(opp)
    return opp


def list_opportunities(
    session: Session,
    *,
    limit: int = 20,
    offset: int = 0,
    q: str | None = None,
    opportunity_type: str | None = None,
    location: str | None = None,
    experience_level: str | None = None,
    work_mode: str | None = None,
    published_only: bool = True,
    include_inactive: bool = False,
    user_id=None,
    sort: str = "newest",
) -> dict:
    stmt = select(Opportunity)
    count_stmt = select(func.count()).select_from(Opportunity)

    filters = []
    if published_only:
        filters.append(Opportunity.is_published.is_(True))
        filters.append(Opportunity.is_active.is_(True))
    elif not include_inactive:
        filters.append(Opportunity.is_active.is_(True))
    if opportunity_type:
        filters.append(Opportunity.opportunity_type == opportunity_type)
    if experience_level:
        filters.append(Opportunity.experience_level == experience_level)
    if work_mode:
        filters.append(Opportunity.work_mode == work_mode)
    if location:
        filters.append(func.lower(Opportunity.location).like(f"%{location.strip().lower()}%"))
    if q:
        pattern = f"%{q.strip().lower()}%"
        # search title/company/description/skills_required textually
        filters.append(or_(
            func.lower(Opportunity.title).like(pattern),
            func.lower(Opportunity.company).like(pattern),
            func.lower(func.coalesce(Opportunity.description, "")).like(pattern),
            func.lower(func.coalesce(Opportunity.location, "")).like(pattern),
            func.lower(func.coalesce(Opportunity.eligibility, "")).like(pattern),
            func.lower(func.coalesce(func.cast(Opportunity.skills_required, String), "")).like(pattern),
            func.lower(func.coalesce(func.cast(Opportunity.preferred_skills, String), "")).like(pattern),
        ))

    for f in filters:
        stmt = stmt.where(f)
        count_stmt = count_stmt.where(f)

    total = session.scalar(count_stmt) or 0

    if user_id is not None and sort == "relevance":
        # The opportunity catalogue is admin-curated and small; computing
        # deterministic relevance across the filtered set lets us sort by fit.
        rows = list(
            session.scalars(stmt.order_by(Opportunity.created_at.desc())).all()
        )
        relevance_by_id = _relevance_map(session, user_id, rows)

        def sort_key(opp: Opportunity):
            rel = relevance_by_id.get(opp.id)
            score = rel.match_score if rel is not None and rel.match_score is not None else -1
            created = opp.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            return (-score, -created.timestamp())

        rows.sort(key=sort_key)
        page = rows[offset : offset + limit]
    else:
        page = list(
            session.scalars(
                stmt.order_by(Opportunity.created_at.desc()).limit(limit).offset(offset)
            ).all()
        )
        relevance_by_id = (
            _relevance_map(session, user_id, page) if user_id is not None else {}
        )

    return {
        "items": [
            _serialize(opp, relevance_by_id.get(opp.id)) for opp in page
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def get_opportunity(
    session: Session,
    opportunity_id: UUID,
    *,
    published_only: bool = True,
    user_id=None,
) -> OpportunityResponse:
    opp = session.get(Opportunity, opportunity_id)
    if opp is None:
        raise OpportunityNotFoundError("Opportunity not found.")
    if published_only and (not opp.is_published or not opp.is_active):
        raise OpportunityNotFoundError("Opportunity not found.")
    relevance = _relevance_map(session, user_id, [opp]).get(opp.id) if user_id is not None else None
    return _serialize(opp, relevance)


def update_opportunity(session: Session, opportunity_id: UUID, payload) -> Opportunity:
    opp = session.get(Opportunity, opportunity_id)
    if opp is None:
        raise OpportunityNotFoundError("Opportunity not found.")
    data = payload.model_dump(exclude_unset=True)
    if "application_url" in data and data["application_url"] == "":
        data["application_url"] = None
    for k, v in data.items():
        setattr(opp, k, v)
    session.commit()
    session.refresh(opp)
    return opp


def delete_opportunity(session: Session, opportunity_id: UUID) -> None:
    opp = session.get(Opportunity, opportunity_id)
    if opp is None:
        raise OpportunityNotFoundError("Opportunity not found.")
    session.delete(opp)
    session.commit()
