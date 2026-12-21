import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.models import Resume, JobDescription, ResumeAnalysis, ResumeRewrite
from app.schemas.resume_analysis import ResumeAnalysisResponse
from app.schemas.resume_rewrite import (
    ResumeRewriteCreate,
    ResumeRewriteResponse,
    ResumeRewriteList,
)
from app.services.resume_rewrite import (
    create_resume_rewrite,
    list_user_rewrites,
    get_rewrite,
    delete_rewrite,
    get_rewrite_by_section,
    generate_rewrite,
)
from app.services.resume import get_user_resumes
from sqlalchemy import select
from app.models import JobDescription
from app.services.resume_analysis import get_resume_analysis

router = APIRouter(tags=["resume-rewrites"])


@router.post(
    "/", response_model=ResumeRewriteResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_csrf)]
)
async def create_resume_rewrite_endpoint(
    input: ResumeRewriteCreate,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Create a new resume rewrite for a selected section.

    - Validates ownership of the resume.
    - Generates deterministic improvements targeted to the job description.
    - Saves the result for later retrieval.
    - Returns the full rewrite record with explanations.
    """
    rewrite = create_resume_rewrite(
        db=session,
        user_id=uuid.UUID(str(current_user.id)),
        resume_id=input.resume_id,
        job_description_id=input.job_description_id,
        section=input.section,
        analysis_id=input.analysis_id,
    )
    return rewrite


@router.get("/", response_model=list[ResumeRewriteResponse])
async def list_resume_rewrites(
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """List all resume rewrites for the authenticated user."""
    rewrites = list_user_rewrites(session, uuid.UUID(str(current_user.id)))
    return rewrites


@router.get("/{rewrite_id}", response_model=ResumeRewriteResponse)
async def retrieve_resume_rewrite(
    rewrite_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Retrieve a specific resume rewrite.

    Enforces ownership; raises 404 if the rewrite does not belong to the user.
    """
    rewrite = get_rewrite(session, rewrite_id, uuid.UUID(str(current_user.id)))
    if rewrite is None:
        raise HTTPException(status_code=404, detail="Rewrite not found.")
    return rewrite


@router.delete("/{rewrite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_resume_rewrite_endpoint(
    rewrite_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
    _csrf_token: str = Depends(require_csrf),
):
    """Delete the authenticated user's rewrite.

    Raises 404 if the rewrite does not belong to the user.
    """
    success = delete_rewrite(session, rewrite_id, uuid.UUID(str(current_user.id)))
    if not success:
        raise HTTPException(status_code=404, detail="Rewrite not found.")
    return None