import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.models import Resume, ResumeVersion, User
from app.schemas.resume_version import (
    ResumeVersionCreate,
    ResumeVersionResponse,
    ResumeVersionListItem,
    ResumeVersionListResponse,
)
from app.services.resume_version import (
    create_resume_version,
    list_user_versions,
    get_user_version,
    update_resume_version,
    delete_resume_version,
)
from app.services.resume import get_resume


router = APIRouter(tags=["resume-versions"])


def _parse_uuid(value: str, label: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"Invalid {label}.")


@router.post(
    "/", response_model=ResumeVersionResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_csrf)]
)
async def create_resume_version_endpoint(
    input: ResumeVersionCreate,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Create a new resume version.

    - Validates ownership of the resume.
    - Saves the edited version.
    - Returns the full version record.
    """
    resume_id = _parse_uuid(input.resume_id, "resume_id")
    user_id = uuid.UUID(str(current_user.id))
    resume = await get_resume(resume_id, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    version = create_resume_version(
        db=session,
        user_id=user_id,
        resume_id=resume_id,
        name=input.name,
        description=input.description,
        content=input.content,
        template=input.template,
        version_number=input.version_number,
        is_default=input.is_default,
    )
    return version


@router.get("/", response_model=list[ResumeVersionResponse])
async def list_resume_versions(
    resume_id: str | None = Query(default=None, description="Filter versions by resume"),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """List resume versions for the authenticated user.

    When resume_id is provided, returns only versions for that owned resume.
    """
    user_id = uuid.UUID(str(current_user.id))
    resume_uuid: uuid.UUID | None = None
    if resume_id is not None:
        resume_uuid = _parse_uuid(resume_id, "resume_id")
        resume = await get_resume(resume_uuid, current_user, session)
        if resume is None:
            raise HTTPException(status_code=404, detail="Resume not found.")
    versions = list_user_versions(session, user_id, resume_id=resume_uuid)
    return versions


@router.get("/{version_id}", response_model=ResumeVersionResponse)
async def retrieve_resume_version(
    version_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Retrieve a specific resume version.

    Enforces ownership; raises 404 if the version does not belong to the user.
    """
    version = get_user_version(session, version_id, uuid.UUID(str(current_user.id)))
    if version is None:
        raise HTTPException(status_code=404, detail="Resume version not found.")
    return version


@router.put("/{version_id}", response_model=ResumeVersionResponse, dependencies=[Depends(require_csrf)])
async def update_resume_version_endpoint(
    version_id: uuid.UUID,
    input: ResumeVersionCreate,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Update an existing resume version."""
    version = update_resume_version(
        db=session,
        version_id=version_id,
        user_id=uuid.UUID(str(current_user.id)),
        name=input.name,
        description=input.description,
        content=input.content,
        template=input.template,
        version_number=input.version_number,
        is_default=input.is_default,
    )
    if version is None:
        raise HTTPException(status_code=404, detail="Resume version not found.")
    return version


@router.delete("/{version_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_resume_version_endpoint(
    version_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
    _csrf_token: str = Depends(require_csrf),
):
    """Delete the authenticated user's resume version."""
    success = delete_resume_version(
        session, version_id, uuid.UUID(str(current_user.id))
    )
    if not success:
        raise HTTPException(status_code=404, detail="Resume version not found.")
    return None