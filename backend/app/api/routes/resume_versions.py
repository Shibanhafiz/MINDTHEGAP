import uuid

from fastapi import APIRouter, Depends, HTTPException, status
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
    # Verify ownership
    resume = await get_resume(uuid.UUID(str(input.resume_id)), current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    version = create_resume_version(
        db=session,
        user_id=uuid.UUID(str(current_user.id)),
        resume_id=input.resume_id,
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
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """List all resume versions for the authenticated user."""
    versions = list_user_versions(session, uuid.UUID(str(current_user.id)))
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