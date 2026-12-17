import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Skill, SkillCategory, UserSkill
from app.schemas.skill import (
    CatalogueResponse,
    SkillCreate,
    SkillResponse,
    SkillSummary,
    SkillUpdate,
)


class SkillNotFoundError(AppError):
    pass


class DuplicateSkillError(AppError):
    pass


class UserSkillNotFoundError(AppError):
    pass


def _to_response(row) -> SkillResponse:
    record, skill_name, category_name = row
    return SkillResponse(
        id=str(record.id),
        skill_id=str(record.skill_id),
        skill_name=skill_name,
        category_name=category_name,
        proficiency_level=record.proficiency_level,
        acquisition_source=record.acquisition_source,
        years_of_experience=record.years_of_experience,
        evidence_url=record.evidence_url,
        notes=record.notes,
        evidence_type=record.evidence_type,
        source=record.source,
        confidence=record.confidence,
        verified=record.evidence_type == "assessment_verified",
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _base_query(user_id):
    return (
        select(UserSkill, Skill.name, SkillCategory.name)
        .join(Skill, UserSkill.skill_id == Skill.id)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(UserSkill.user_id == user_id)
    )


def get_catalogue(session: Session) -> CatalogueResponse:
    categories = session.scalars(
        select(SkillCategory).order_by(SkillCategory.name)
    ).all()
    skills = session.execute(
        select(Skill, SkillCategory.name)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .order_by(Skill.name)
    ).all()
    return CatalogueResponse(
        categories=[
            {"id": str(c.id), "name": c.name, "description": c.description}
            for c in categories
        ],
        skills=[
            {
                "id": str(skill.id),
                "name": skill.name,
                "normalized_name": skill.normalized_name,
                "category_id": str(skill.category_id) if skill.category_id else None,
                "category_name": category_name or skill.category,
                "description": skill.description,
            }
            for skill, category_name in skills
        ],
    )


def list_user_skills(
    session: Session,
    user_id,
    search: str | None = None,
    category: str | None = None,
    proficiency: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[SkillResponse]:
    stmt = _base_query(user_id)
    if search:
        stmt = stmt.where(func.lower(Skill.name).contains(search.strip().lower(), autoescape=True))
    if category:
        stmt = stmt.where(
            or_(SkillCategory.name == category, Skill.category == category)
        )
    if proficiency:
        stmt = stmt.where(UserSkill.proficiency_level == proficiency)
    stmt = stmt.order_by(Skill.name).offset(offset).limit(limit)
    return [_to_response(row) for row in session.execute(stmt).all()]


def get_user_skill(session: Session, user_id, user_skill_id) -> SkillResponse:
    try:
        parsed_id = uuid.UUID(str(user_skill_id))
    except (ValueError, TypeError):
        raise UserSkillNotFoundError("Skill record not found.")
    row = session.execute(
        _base_query(user_id).where(UserSkill.id == parsed_id)
    ).first()
    if row is None:
        raise UserSkillNotFoundError("Skill record not found.")
    return _to_response(row)


def create_user_skill(session: Session, user_id, payload: SkillCreate) -> SkillResponse:
    try:
        skill_id = uuid.UUID(payload.skill_id)
    except (ValueError, TypeError):
        raise SkillNotFoundError("Selected skill does not exist.")

    skill = session.get(Skill, skill_id)
    if skill is None:
        raise SkillNotFoundError("Selected skill does not exist.")

    duplicate = session.scalar(
        select(UserSkill.id).where(
            UserSkill.user_id == user_id, UserSkill.skill_id == skill_id
        )
    )
    if duplicate:
        raise DuplicateSkillError("You have already added this skill.")

    record = UserSkill(
        user_id=user_id,
        skill_id=skill_id,
        proficiency_level=payload.proficiency_level,
        acquisition_source=payload.acquisition_source,
        years_of_experience=payload.years_of_experience,
        evidence_url=payload.evidence_url,
        notes=payload.notes,
    )
    session.add(record)
    session.commit()
    session.refresh(record)
    return get_user_skill(session, user_id, record.id)


def update_user_skill(
    session: Session, user_id, user_skill_id, payload: SkillUpdate
) -> SkillResponse:
    try:
        parsed_id = uuid.UUID(str(user_skill_id))
    except (ValueError, TypeError):
        raise UserSkillNotFoundError("Skill record not found.")

    record = session.scalar(
        select(UserSkill).where(
            UserSkill.id == parsed_id, UserSkill.user_id == user_id
        )
    )
    if record is None:
        raise UserSkillNotFoundError("Skill record not found.")

    for field in (
        "proficiency_level",
        "acquisition_source",
        "years_of_experience",
        "evidence_url",
        "notes",
    ):
        if field in payload.model_fields_set:
            setattr(record, field, getattr(payload, field))
    session.commit()
    return get_user_skill(session, user_id, parsed_id)


def delete_user_skill(session: Session, user_id, user_skill_id) -> None:
    try:
        parsed_id = uuid.UUID(str(user_skill_id))
    except (ValueError, TypeError):
        raise UserSkillNotFoundError("Skill record not found.")

    record = session.scalar(
        select(UserSkill).where(
            UserSkill.id == parsed_id, UserSkill.user_id == user_id
        )
    )
    if record is None:
        raise UserSkillNotFoundError("Skill record not found.")
    session.delete(record)
    session.commit()


def get_summary(session: Session, user_id) -> SkillSummary:
    rows = session.execute(_base_query(user_id)).all()
    summaries = [_to_response(row) for row in rows]
    counts = {"beginner": 0, "intermediate": 0, "advanced": 0}
    by_category: dict[str, int] = {}
    for item in summaries:
        counts[item.proficiency_level] = counts.get(item.proficiency_level, 0) + 1
        category = item.category_name or "Uncategorized"
        by_category[category] = by_category.get(category, 0) + 1
    return SkillSummary(
        total=len(summaries),
        beginner=counts["beginner"],
        intermediate=counts["intermediate"],
        advanced=counts["advanced"],
        by_category=by_category,
    )
