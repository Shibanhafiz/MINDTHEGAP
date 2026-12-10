from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db_session, require_admin, require_csrf
from app.core.errors import AppError
from app.schemas.admin import (
    AdminStatsResponse,
    AdminUserListResponse,
    AdminUserResponse,
    AdminUserUpdateRequest,
    AssessmentQuestionCreateRequest,
    AssessmentQuestionListResponse,
    AssessmentQuestionUpdateRequest,
    AssessmentQuestionAdminResponse,
)
from app.services.admin import (
    AdminConflictError,
    AdminNotFoundError,
    create_question,
    get_stats,
    list_questions,
    list_users,
    set_user_active,
    update_question,
)

router = APIRouter(tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/stats", response_model=AdminStatsResponse)
def admin_stats(session: Session = Depends(get_db_session)):
    return get_stats(session)


@router.get("/users", response_model=AdminUserListResponse)
def admin_users(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str | None = Query(default=None, max_length=100),
    session: Session = Depends(get_db_session),
):
    return list_users(session, limit=limit, offset=offset, q=q)


@router.patch("/users/{user_id}", response_model=AdminUserResponse, dependencies=[Depends(require_csrf)])
def admin_update_user(
    user_id: UUID,
    payload: AdminUserUpdateRequest,
    session: Session = Depends(get_db_session),
    admin=Depends(require_admin),
):
    try:
        return set_user_active(session, user_id=user_id, is_active=payload.is_active, actor_id=admin.id)
    except AdminNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except AdminConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/assessment-questions", response_model=AssessmentQuestionListResponse)
def admin_list_questions(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    skill_id: UUID | None = None,
    difficulty: str | None = Query(default=None, pattern="^(beginner|intermediate|advanced)$"),
    session: Session = Depends(get_db_session),
):
    return list_questions(session, limit=limit, offset=offset, skill_id=skill_id, difficulty=difficulty)


@router.post("/assessment-questions", response_model=AssessmentQuestionAdminResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_csrf)])
def admin_create_question(
    payload: AssessmentQuestionCreateRequest,
    session: Session = Depends(get_db_session),
):
    try:
        return create_question(session, payload)
    except (AdminNotFoundError,) as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except (AdminConflictError, AppError) as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.patch("/assessment-questions/{question_id}", response_model=AssessmentQuestionAdminResponse, dependencies=[Depends(require_csrf)])
def admin_update_question(
    question_id: UUID,
    payload: AssessmentQuestionUpdateRequest,
    session: Session = Depends(get_db_session),
):
    try:
        return update_question(session, question_id, payload)
    except AdminNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except (AdminConflictError, AppError) as exc:
        raise HTTPException(status_code=409, detail=str(exc))
