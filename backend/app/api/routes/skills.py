from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.core.errors import AppError
from app.schemas.skill import (
    CatalogueResponse,
    SkillCreate,
    SkillResponse,
    SkillSummary,
    SkillUpdate,
)
from app.services.skills import (
    DuplicateSkillError,
    SkillNotFoundError,
    UserSkillNotFoundError,
    create_user_skill,
    delete_user_skill,
    get_catalogue,
    get_summary,
    get_user_skill,
    list_user_skills,
    update_user_skill,
)

router = APIRouter(tags=["skills"])

ProficiencyFilter = Literal["beginner", "intermediate", "advanced"]


@router.get("/catalogue", response_model=CatalogueResponse)
def catalogue(session: Session = Depends(get_db_session)):
    return get_catalogue(session)


@router.get("/summary", response_model=SkillSummary)
def summary(
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return get_summary(session, current_user.id)


@router.get("", response_model=list[SkillResponse])
def list_skills(
    search: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None, max_length=100),
    proficiency: ProficiencyFilter | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return list_user_skills(
        session,
        current_user.id,
        search=search,
        category=category,
        proficiency=proficiency,
        limit=limit,
        offset=offset,
    )


@router.post(
    "",
    response_model=SkillResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def add_skill(
    payload: SkillCreate,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return create_user_skill(session, current_user.id, payload)
    except SkillNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except DuplicateSkillError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except AppError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/{user_skill_id}", response_model=SkillResponse)
def read_skill(
    user_skill_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_user_skill(session, current_user.id, user_skill_id)
    except UserSkillNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.patch(
    "/{user_skill_id}",
    response_model=SkillResponse,
    dependencies=[Depends(require_csrf)],
)
def edit_skill(
    user_skill_id: str,
    payload: SkillUpdate,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return update_user_skill(session, current_user.id, user_skill_id, payload)
    except UserSkillNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except AppError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete(
    "/{user_skill_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def remove_skill(
    user_skill_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        delete_user_skill(session, current_user.id, user_skill_id)
    except UserSkillNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
