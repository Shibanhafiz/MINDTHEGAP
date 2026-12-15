from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.models import (
    AssessmentAttempt,
    AssessmentOption,
    AssessmentQuestion,
    GapAnalysis,
    Opportunity,
    Report,
    Skill,
    User,
    UserRole,
)
from app.schemas.admin import AssessmentQuestionCreateRequest, AssessmentQuestionUpdateRequest


class AdminNotFoundError(AppError):
    pass


class AdminConflictError(AppError):
    pass


def _is_duplicate_question_error(exc: IntegrityError) -> bool:
    """Only classify the question uniqueness constraint as a duplicate conflict."""
    orig = getattr(exc, "orig", None)
    diag = getattr(orig, "diag", None)
    detail = getattr(diag, "message_detail", None) or ""
    text = f"{detail} {getattr(orig, 'args', '')}".lower()
    return "assessment_questions_skill_difficulty_text_key" in text or (
        "assessment_questions" in text and "unique" in text
    )


def _normalize_role(user: User) -> str:
    return user.role_record.role if user.role_record else "user"


def get_stats(session: Session) -> dict:
    total_users = session.scalar(select(func.count()).select_from(User)) or 0
    active_users = session.scalar(select(func.count()).select_from(User).where(User.is_active.is_(True))) or 0
    total_skills = session.scalar(select(func.count()).select_from(Skill)) or 0
    total_assessments_taken = session.scalar(
        select(func.count()).select_from(AssessmentAttempt).where(AssessmentAttempt.status == "submitted")
    ) or 0
    total_gap_analyses = session.scalar(select(func.count()).select_from(GapAnalysis)) or 0
    total_opportunities = session.scalar(select(func.count()).select_from(Opportunity)) or 0
    published_opportunities = session.scalar(
        select(func.count()).select_from(Opportunity).where(Opportunity.is_published.is_(True), Opportunity.is_active.is_(True))
    ) or 0
    open_reports = session.scalar(
        select(func.count()).select_from(Report).where(Report.status.in_(["open", "under_review"]))
    ) or 0
    return {
        "total_users": total_users,
        "active_users": active_users,
        "disabled_users": total_users - active_users,
        "total_skills": total_skills,
        "total_assessments_taken": total_assessments_taken,
        "total_gap_analyses": total_gap_analyses,
        "total_opportunities": total_opportunities,
        "published_opportunities": published_opportunities,
        "open_reports": open_reports,
    }


def list_users(session: Session, *, limit: int = 20, offset: int = 0, q: str | None = None) -> dict:
    stmt = select(User).options(selectinload(User.role_record)).order_by(User.created_at.desc())
    count_stmt = select(func.count()).select_from(User)
    if q:
        pattern = f"%{q.strip().lower()}%"
        filt = or_(func.lower(User.full_name).like(pattern), func.lower(User.email).like(pattern))
        stmt = stmt.where(filt)
        count_stmt = count_stmt.where(filt)
    total = session.scalar(count_stmt) or 0
    items = session.scalars(stmt.limit(limit).offset(offset)).all()
    return {
        "items": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "role": _normalize_role(u),
                "is_active": u.is_active,
                "created_at": u.created_at,
            }
            for u in items
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def set_user_active(session: Session, *, user_id: UUID, is_active: bool, actor_id: UUID) -> dict:
    user = session.get(User, user_id)
    if user is None:
        raise AdminNotFoundError("User not found.")
    if user.id == actor_id and not is_active:
        raise AdminConflictError("You cannot disable your own account.")
    role = _normalize_role(user)
    if role == "admin" and not is_active:
        # prevent locking out the only admin
        admin_count = session.scalar(
            select(func.count())
            .select_from(UserRole)
            .join(User, User.id == UserRole.user_id)
            .where(UserRole.role == "admin", User.is_active.is_(True))
        ) or 0
        if admin_count <= 1:
            raise AdminConflictError("Cannot disable the last administrator account.")
    user.is_active = is_active
    session.commit()
    session.refresh(user)
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": role,
        "is_active": user.is_active,
        "created_at": user.created_at,
    }


def _question_to_dict(q: AssessmentQuestion) -> dict:
    return {
        "id": q.id,
        "skill_id": q.skill_id,
        "skill_name": q.skill.name if q.skill else "",
        "question_text": q.question_text,
        "difficulty": q.difficulty,
        "explanation": q.explanation,
        "is_active": q.is_active,
        "created_at": q.created_at,
        "updated_at": q.updated_at,
        "options": [
            {
                "id": o.id,
                "option_text": o.option_text,
                "display_order": o.display_order,
                "is_correct": o.is_correct,
            }
            for o in sorted(q.options, key=lambda x: x.display_order)
        ],
    }


def list_questions(session: Session, *, limit: int = 20, offset: int = 0, skill_id: UUID | None = None, difficulty: str | None = None) -> dict:
    stmt = select(AssessmentQuestion).options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill)).order_by(AssessmentQuestion.created_at.desc())
    count_stmt = select(func.count()).select_from(AssessmentQuestion)
    if skill_id:
        stmt = stmt.where(AssessmentQuestion.skill_id == skill_id)
        count_stmt = count_stmt.where(AssessmentQuestion.skill_id == skill_id)
    if difficulty:
        stmt = stmt.where(AssessmentQuestion.difficulty == difficulty)
        count_stmt = count_stmt.where(AssessmentQuestion.difficulty == difficulty)
    total = session.scalar(count_stmt) or 0
    items = session.scalars(stmt.limit(limit).offset(offset)).all()
    return {"items": [_question_to_dict(q) for q in items], "total": total, "limit": limit, "offset": offset}


def _validate_options(options: list[dict]) -> list[dict]:
    if len(options) < 2:
        raise AdminConflictError("At least two options are required.")
    correct = [o for o in options if o["is_correct"]]
    if len(correct) != 1:
        raise AdminConflictError("Exactly one option must be marked correct.")
    orders = [o["display_order"] for o in options]
    if len(set(orders)) != len(orders):
        raise AdminConflictError("Option display orders must be unique.")
    return options


def create_question(session: Session, payload: AssessmentQuestionCreateRequest) -> dict:
    skill = session.get(Skill, payload.skill_id)
    if skill is None:
        raise AdminNotFoundError("Skill not found.")
    opts = _validate_options([o.model_dump() for o in payload.options])
    duplicate = session.scalar(
        select(AssessmentQuestion.id).where(
            AssessmentQuestion.skill_id == payload.skill_id,
            AssessmentQuestion.difficulty == payload.difficulty,
            AssessmentQuestion.question_text == payload.question_text.strip(),
        )
    )
    if duplicate is not None:
        raise AdminConflictError(
            "A question with this text already exists for this skill and difficulty."
        )
    question = AssessmentQuestion(
        skill_id=payload.skill_id,
        question_text=payload.question_text.strip(),
        difficulty=payload.difficulty,
        explanation=payload.explanation.strip(),
        is_active=payload.is_active,
    )
    session.add(question)
    session.flush()
    for o in opts:
        session.add(AssessmentOption(
            question_id=question.id,
            option_text=o["option_text"].strip(),
            display_order=o["display_order"],
            is_correct=o["is_correct"],
        ))
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if _is_duplicate_question_error(exc):
            raise AdminConflictError(
                "A question with this text already exists for this skill and difficulty."
            ) from exc
        raise
    session.refresh(question)
    # reload with relations
    question = session.scalar(
        select(AssessmentQuestion).options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill)).where(AssessmentQuestion.id == question.id)
    )
    return _question_to_dict(question)


def update_question(session: Session, question_id: UUID, payload: AssessmentQuestionUpdateRequest) -> dict:
    question = session.scalar(
        select(AssessmentQuestion).options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill)).where(AssessmentQuestion.id == question_id)
    )
    if question is None:
        raise AdminNotFoundError("Question not found.")

    data = payload.model_dump(exclude_unset=True)
    options = data.pop("options", None)

    if "question_text" in data and data["question_text"] is not None:
        question.question_text = data["question_text"].strip()
    if "difficulty" in data and data["difficulty"] is not None:
        question.difficulty = data["difficulty"]
    if "explanation" in data and data["explanation"] is not None:
        question.explanation = data["explanation"].strip()
    if "is_active" in data and data["is_active"] is not None:
        question.is_active = data["is_active"]

    from app.models import AssessmentAttemptAnswer
    has_answers = session.scalar(select(func.count()).select_from(AssessmentAttemptAnswer).where(AssessmentAttemptAnswer.question_id == question.id)) or 0
    content_changes = any(
        data.get(k) is not None
        for k in ("question_text", "difficulty", "explanation")
    ) or options is not None
    if has_answers and content_changes:
        raise AdminConflictError("This question has attempt answers. Only activation can be changed; deactivate it instead of editing content.")

    if options is not None:
        opts = _validate_options(options)
        for existing in list(question.options):
            session.delete(existing)
        session.flush()
        for o in opts:
            session.add(AssessmentOption(
                question_id=question.id,
                option_text=o["option_text"].strip(),
                display_order=o["display_order"],
                is_correct=o["is_correct"],
            ))

    with session.no_autoflush:
        duplicate = session.scalar(
            select(AssessmentQuestion.id).where(
                AssessmentQuestion.skill_id == question.skill_id,
                AssessmentQuestion.difficulty == question.difficulty,
                AssessmentQuestion.question_text == question.question_text,
                AssessmentQuestion.id != question.id,
            )
        )
    if duplicate is not None:
        session.rollback()
        raise AdminConflictError(
            "A question with this text already exists for this skill and difficulty."
        )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if _is_duplicate_question_error(exc):
            raise AdminConflictError(
                "A question with this text already exists for this skill and difficulty."
            ) from exc
        raise
    question = session.scalar(
        select(AssessmentQuestion).options(selectinload(AssessmentQuestion.options), selectinload(AssessmentQuestion.skill)).where(AssessmentQuestion.id == question_id)
    )
    return _question_to_dict(question)
