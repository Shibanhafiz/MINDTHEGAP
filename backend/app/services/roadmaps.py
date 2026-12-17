from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import GapAnalysis, JobDescription, Roadmap, RoadmapItem
from app.schemas.roadmap import (
    RoadmapDetail,
    RoadmapItemResponse,
    RoadmapListResponse,
    RoadmapSummary,
)
from .gap_analysis import evaluate_gap_skills

# Same ordering contract as gap-analysis recommendations.
_GROUPS = (
    ("required", "missing"),
    ("required", "partial"),
    ("preferred", "missing"),
    ("preferred", "partial"),
)


class RoadmapNotFoundError(AppError):
    pass


class RoadmapItemNotFoundError(AppError):
    pass


class RoadmapGapAnalysisNotFoundError(AppError):
    pass


class RoadmapGapAnalysisMissingError(AppError):
    pass


def _parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def _job_label(jd: JobDescription) -> str:
    title = (jd.title or "").strip()
    company = (jd.company or "").strip()
    if title and company:
        return f"{title} at {company}"
    if title:
        return title
    if company:
        return company
    return "your target role"


def _roadmap_title(jd: JobDescription) -> str:
    title = (jd.title or "").strip()
    company = (jd.company or "").strip()
    if title and company:
        return f"Roadmap: {title} at {company}"
    if title:
        return f"Roadmap: {title}"
    if company:
        return f"Roadmap: {company}"
    return "Learning roadmap"


def _roadmap_description(jd: JobDescription) -> str:
    return (
        f"Personalized plan for {_job_label(jd)}, generated deterministically from "
        "your gap analysis. Steps are ordered as required-missing, required-partial, "
        "preferred-missing, then preferred-partial, and refresh with your current "
        "skills, assessments, and GitHub evidence."
    )


def _desired_items(evaluated, job_label: str) -> list[dict]:
    desired: list[dict] = []
    for req_type, status in _GROUPS:
        for result in evaluated:
            if result.requirement_type != req_type or result.status != status:
                continue
            if status == "missing":
                item_type = "learning"
                title = f"Learn {result.skill_name}"
                if req_type == "required":
                    priority = "high"
                    why = (
                        f"{result.skill_name} is required for {job_label} and no "
                        "supporting evidence is on your profile yet."
                    )
                else:
                    priority = "medium"
                    why = (
                        f"{result.skill_name} is preferred for {job_label}; address "
                        "it after the required gaps are covered."
                    )
            else:
                item_type = "verification"
                title = f"Verify {result.skill_name} with an assessment"
                if req_type == "required":
                    priority = "high"
                    why = (
                        f"{result.skill_name} is required for {job_label}, but your "
                        "current evidence is only partial (self-declared or "
                        "GitHub-detected) and not assessment-verified."
                    )
                else:
                    priority = "low"
                    why = (
                        f"{result.skill_name} is preferred for {job_label} and "
                        "currently has partial evidence only."
                    )
            desired.append({
                "skill_id": result.skill_id,
                "skill_name": result.skill_name,
                "requirement_type": req_type,
                "status": status,
                "type": item_type,
                "priority": priority,
                "milestone": "Required skills" if req_type == "required" else "Preferred skills",
                "title": title,
                "description": result.explanation,
                "why_it_matters": why,
                "recommended_action": result.recommended_action,
            })
    return desired


def _apply_refresh(
    session: Session,
    roadmap: Roadmap,
    analysis: GapAnalysis,
    jd: JobDescription,
) -> None:
    payload = analysis.results or {}
    required = list(payload.get("required_skills", []))
    preferred = list(payload.get("preferred_skills", []))
    evaluated = evaluate_gap_skills(session, roadmap.user_id, required, preferred)
    desired = _desired_items(evaluated, _job_label(jd))

    roadmap.title = _roadmap_title(jd)
    roadmap.description = _roadmap_description(jd)
    roadmap.job_title = jd.title
    roadmap.company = jd.company
    roadmap.updated_at = datetime.now(timezone.utc)

    existing = list(
        session.scalars(
            select(RoadmapItem)
            .where(RoadmapItem.roadmap_id == roadmap.id)
            .order_by(RoadmapItem.order_index)
        ).all()
    )
    existing_by_key: dict[tuple[str | None, str], RoadmapItem] = {}
    for item in existing:
        key = (str(item.skill_id) if item.skill_id else None, item.type)
        existing_by_key.setdefault(key, item)

    # Park current order indexes below zero so reordering cannot trip the
    # (roadmap_id, order_index) unique constraint on flush.
    for offset, item in enumerate(existing, start=1):
        item.order_index = -offset
    session.flush()

    used: set[int] = set()
    new_items: list[tuple[dict, int]] = []
    for index, spec in enumerate(desired, start=1):
        key = (spec["skill_id"], spec["type"])
        item = existing_by_key.get(key)
        if item is not None and id(item) not in used:
            item.milestone = spec["milestone"]
            item.title = spec["title"]
            item.description = spec["description"]
            item.order_index = index
            item.skill_id = uuid.UUID(spec["skill_id"]) if spec["skill_id"] else None
            item.skill_name = spec["skill_name"]
            item.requirement_type = spec["requirement_type"]
            item.priority = spec["priority"]
            item.why_it_matters = spec["why_it_matters"]
            item.recommended_action = spec["recommended_action"]
            used.add(id(item))
        else:
            new_items.append((spec, index))

    next_index = len(desired) + 1
    for item in existing:
        if id(item) in used:
            continue
        if item.is_completed:
            # Completed steps stay as progress history after a refresh.
            item.milestone = "Completed earlier"
            item.order_index = next_index
            next_index += 1
        else:
            session.delete(item)

    session.flush()

    for spec, index in new_items:
        session.add(
            RoadmapItem(
                roadmap_id=roadmap.id,
                milestone=spec["milestone"],
                title=spec["title"],
                description=spec["description"],
                type=spec["type"],
                order_index=index,
                is_completed=False,
                skill_id=uuid.UUID(spec["skill_id"]) if spec["skill_id"] else None,
                skill_name=spec["skill_name"],
                requirement_type=spec["requirement_type"],
                priority=spec["priority"],
                why_it_matters=spec["why_it_matters"],
                recommended_action=spec["recommended_action"],
            )
        )
    session.flush()


def _resolve_gap_analysis(
    session: Session, user_id, gap_analysis_id: str | None
) -> tuple[GapAnalysis, JobDescription]:
    query = (
        select(GapAnalysis, JobDescription)
        .join(JobDescription, GapAnalysis.job_description_id == JobDescription.id)
        .where(GapAnalysis.user_id == user_id)
    )
    if gap_analysis_id:
        parsed = _parse_uuid(gap_analysis_id)
        if parsed is None:
            raise RoadmapGapAnalysisNotFoundError("Gap analysis not found.")
        row = session.execute(query.where(GapAnalysis.id == parsed)).first()
        if row is None:
            raise RoadmapGapAnalysisNotFoundError("Gap analysis not found.")
        return row
    row = session.execute(
        query.order_by(GapAnalysis.created_at.desc())
    ).first()
    if row is None:
        raise RoadmapGapAnalysisNotFoundError(
            "Create a gap analysis before generating a roadmap."
        )
    return row


def _get_owned_roadmap(session: Session, user_id, roadmap_id) -> Roadmap:
    parsed = _parse_uuid(roadmap_id)
    if parsed is None:
        raise RoadmapNotFoundError("Roadmap not found.")
    roadmap = session.scalar(
        select(Roadmap).where(Roadmap.id == parsed, Roadmap.user_id == user_id)
    )
    if roadmap is None:
        raise RoadmapNotFoundError("Roadmap not found.")
    return roadmap


def _items_for(session: Session, roadmap_id) -> list[RoadmapItem]:
    return list(
        session.scalars(
            select(RoadmapItem)
            .where(RoadmapItem.roadmap_id == roadmap_id)
            .order_by(RoadmapItem.order_index)
        ).all()
    )


def _item_response(item: RoadmapItem) -> RoadmapItemResponse:
    return RoadmapItemResponse(
        id=str(item.id),
        roadmap_id=str(item.roadmap_id),
        milestone=item.milestone,
        title=item.title,
        description=item.description,
        type=item.type,
        order_index=item.order_index,
        is_completed=item.is_completed,
        completed_at=item.completed_at,
        skill_id=str(item.skill_id) if item.skill_id else None,
        skill_name=item.skill_name,
        requirement_type=item.requirement_type,
        priority=item.priority,
        why_it_matters=item.why_it_matters,
        recommended_action=item.recommended_action,
    )


def _summary(roadmap: Roadmap, items: list[RoadmapItem]) -> RoadmapSummary:
    total = len(items)
    completed = sum(1 for item in items if item.is_completed)
    percentage = round((completed / total) * 100) if total else 0
    return RoadmapSummary(
        id=str(roadmap.id),
        gap_analysis_id=str(roadmap.gap_analysis_id) if roadmap.gap_analysis_id else None,
        title=roadmap.title,
        description=roadmap.description,
        job_title=roadmap.job_title,
        company=roadmap.company,
        created_at=roadmap.created_at,
        updated_at=roadmap.updated_at,
        total_items=total,
        completed_items=completed,
        progress_percentage=percentage,
    )


def list_roadmaps(session: Session, user_id) -> RoadmapListResponse:
    roadmaps = list(
        session.scalars(
            select(Roadmap)
            .where(Roadmap.user_id == user_id)
            .order_by(Roadmap.updated_at.desc(), Roadmap.created_at.desc())
        ).all()
    )
    summaries = [_summary(roadmap, _items_for(session, roadmap.id)) for roadmap in roadmaps]
    return RoadmapListResponse(items=summaries, total=len(summaries))


def get_roadmap(session: Session, user_id, roadmap_id) -> RoadmapDetail:
    roadmap = _get_owned_roadmap(session, user_id, roadmap_id)
    items = _items_for(session, roadmap.id)
    summary = _summary(roadmap, items)
    return RoadmapDetail(
        **summary.model_dump(),
        items=[_item_response(item) for item in items],
    )


def list_roadmap_items(
    session: Session, user_id, roadmap_id
) -> list[RoadmapItemResponse]:
    roadmap = _get_owned_roadmap(session, user_id, roadmap_id)
    return [_item_response(item) for item in _items_for(session, roadmap.id)]


def generate_roadmap(
    session: Session, user_id, gap_analysis_id: str | None = None
) -> tuple[RoadmapDetail, bool]:
    """Create or idempotently refresh the roadmap tied to a gap analysis."""
    analysis, jd = _resolve_gap_analysis(session, user_id, gap_analysis_id)
    roadmap = session.scalar(
        select(Roadmap).where(
            Roadmap.user_id == user_id, Roadmap.gap_analysis_id == analysis.id
        )
    )
    created = roadmap is None
    if roadmap is None:
        candidate = Roadmap(
            user_id=user_id,
            gap_analysis_id=analysis.id,
            title=_roadmap_title(jd),
            description=_roadmap_description(jd),
            job_title=jd.title,
            company=jd.company,
        )
        try:
            with session.begin_nested():
                session.add(candidate)
                session.flush()
            roadmap = candidate
        except IntegrityError:
            created = False
            roadmap = session.scalar(
                select(Roadmap).where(
                    Roadmap.user_id == user_id,
                    Roadmap.gap_analysis_id == analysis.id,
                )
            )
            if roadmap is None:
                raise

    _apply_refresh(session, roadmap, analysis, jd)
    session.commit()
    return get_roadmap(session, user_id, str(roadmap.id)), created


def refresh_roadmap(session: Session, user_id, roadmap_id) -> RoadmapDetail:
    roadmap = _get_owned_roadmap(session, user_id, roadmap_id)
    if roadmap.gap_analysis_id is None:
        raise RoadmapGapAnalysisMissingError(
            "The gap analysis for this roadmap no longer exists. Generate a new "
            "roadmap from a current gap analysis."
        )
    row = session.execute(
        select(GapAnalysis, JobDescription)
        .join(JobDescription, GapAnalysis.job_description_id == JobDescription.id)
        .where(
            GapAnalysis.id == roadmap.gap_analysis_id,
            GapAnalysis.user_id == user_id,
        )
    ).first()
    if row is None:
        raise RoadmapGapAnalysisMissingError(
            "The gap analysis for this roadmap no longer exists. Generate a new "
            "roadmap from a current gap analysis."
        )
    analysis, jd = row
    _apply_refresh(session, roadmap, analysis, jd)
    session.commit()
    return get_roadmap(session, user_id, str(roadmap.id))


def update_roadmap_item(
    session: Session, user_id, item_id, is_completed: bool
) -> RoadmapItemResponse:
    parsed = _parse_uuid(item_id)
    if parsed is None:
        raise RoadmapItemNotFoundError("Roadmap item not found.")
    item = session.scalar(
        select(RoadmapItem)
        .join(Roadmap, RoadmapItem.roadmap_id == Roadmap.id)
        .where(RoadmapItem.id == parsed, Roadmap.user_id == user_id)
    )
    if item is None:
        raise RoadmapItemNotFoundError("Roadmap item not found.")
    item.is_completed = is_completed
    item.completed_at = datetime.now(timezone.utc) if is_completed else None
    session.commit()
    session.refresh(item)
    return _item_response(item)
