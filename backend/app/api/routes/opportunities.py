from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_admin, require_csrf
from app.schemas.opportunity import (
    OpportunityCreateRequest,
    OpportunityListResponse,
    OpportunityResponse,
    OpportunityUpdateRequest,
)
from app.services.opportunities import (
    OpportunityNotFoundError,
    create_opportunity,
    delete_opportunity,
    get_opportunity,
    list_opportunities,
    update_opportunity,
)

router = APIRouter(tags=["opportunities"])


@router.get("", response_model=OpportunityListResponse)
def browse_opportunities(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str | None = Query(default=None, max_length=100),
    opportunity_type: str | None = Query(default=None, pattern="^(internship|job|entry_level)$"),
    location: str | None = Query(default=None, max_length=100),
    experience_level: str | None = Query(default=None, pattern="^(entry|junior|mid|senior|any)$"),
    session: Session = Depends(get_db_session),
    _user=Depends(get_current_user),
):
    return list_opportunities(
        session,
        limit=limit,
        offset=offset,
        q=q,
        opportunity_type=opportunity_type,
        location=location,
        experience_level=experience_level,
        published_only=True,
        include_inactive=False,
    )


@router.get("/admin", response_model=OpportunityListResponse, dependencies=[Depends(require_admin)])
def admin_list_opportunities(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str | None = Query(default=None, max_length=100),
    opportunity_type: str | None = Query(default=None, pattern="^(internship|job|entry_level)$"),
    location: str | None = Query(default=None, max_length=100),
    experience_level: str | None = Query(default=None, pattern="^(entry|junior|mid|senior|any)$"),
    include_inactive: bool = False,
    session: Session = Depends(get_db_session),
):
    return list_opportunities(
        session,
        limit=limit,
        offset=offset,
        q=q,
        opportunity_type=opportunity_type,
        location=location,
        experience_level=experience_level,
        published_only=False,
        include_inactive=include_inactive,
    )


@router.get("/{opportunity_id}", response_model=OpportunityResponse)
def get_opportunity_detail(
    opportunity_id: UUID,
    session: Session = Depends(get_db_session),
    _user=Depends(get_current_user),
):
    try:
        return get_opportunity(session, opportunity_id, published_only=True)
    except OpportunityNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/admin/{opportunity_id}", response_model=OpportunityResponse, dependencies=[Depends(require_admin)])
def admin_get_opportunity(opportunity_id: UUID, session: Session = Depends(get_db_session)):
    try:
        return get_opportunity(session, opportunity_id, published_only=False)
    except OpportunityNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("", response_model=OpportunityResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin), Depends(require_csrf)])
def admin_create_opportunity(
    payload: OpportunityCreateRequest,
    session: Session = Depends(get_db_session),
    admin=Depends(require_admin),
):
    return create_opportunity(session, created_by=admin.id, payload=payload)


@router.patch("/{opportunity_id}", response_model=OpportunityResponse, dependencies=[Depends(require_admin), Depends(require_csrf)])
def admin_update_opportunity(
    opportunity_id: UUID,
    payload: OpportunityUpdateRequest,
    session: Session = Depends(get_db_session),
):
    try:
        return update_opportunity(session, opportunity_id, payload)
    except OpportunityNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/{opportunity_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin), Depends(require_csrf)])
def admin_delete_opportunity(opportunity_id: UUID, session: Session = Depends(get_db_session)):
    try:
        delete_opportunity(session, opportunity_id)
    except OpportunityNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return None
