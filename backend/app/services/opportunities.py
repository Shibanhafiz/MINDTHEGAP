from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import String, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Opportunity


class OpportunityNotFoundError(AppError):
    pass


def _now():
    return datetime.now(timezone.utc)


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
    published_only: bool = True,
    include_inactive: bool = False,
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
            func.lower(func.coalesce(func.cast(Opportunity.skills_required, String), "")).like(pattern),
            func.lower(func.coalesce(func.cast(Opportunity.preferred_skills, String), "")).like(pattern),
        ))

    for f in filters:
        stmt = stmt.where(f)
        count_stmt = count_stmt.where(f)

    stmt = stmt.order_by(Opportunity.created_at.desc()).limit(limit).offset(offset)
    total = session.scalar(count_stmt) or 0
    items = session.scalars(stmt).all()
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def get_opportunity(session: Session, opportunity_id: UUID, *, published_only: bool = True) -> Opportunity:
    opp = session.get(Opportunity, opportunity_id)
    if opp is None:
        raise OpportunityNotFoundError("Opportunity not found.")
    if published_only and (not opp.is_published or not opp.is_active):
        raise OpportunityNotFoundError("Opportunity not found.")
    return opp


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
