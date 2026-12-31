import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.models import Resume, JobDescription, ResumeAnalysis
from app.schemas.resume_analysis import (
    ResumeAnalysisCreate,
    ResumeAnalysisResponse,
    ResumeAnalysisList,
)
from app.services.resume_analysis import (
    create_resume_analysis as create_resume_analysis_service,
    get_user_resume_analyses,
    get_resume_analysis,
    delete_resume_analysis as delete_resume_analysis_service,
)

router = APIRouter(tags=["resume-analyses"])


@router.post(
    "/",
    response_model=ResumeAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
async def create_resume_analysis(
    payload: ResumeAnalysisCreate,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Analyze a resume against a job description.

    - Validates ownership of the resume.
    - Performs analysis server-side.
    - Saves the result.
    - Returns the full analysis.
    """
    analysis = await create_resume_analysis_service(
        resume_id=payload.resume_id,
        job_description_id=payload.job_description_id,
        user=current_user,
        db_session_factory=session,
        title=payload.title,
    )
    return ResumeAnalysisResponse.from_orm(analysis)


@router.get("/", response_model=list[ResumeAnalysisResponse])
async def list_resume_analyses(
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """List the authenticated user's resume analyses.

    Supports optional filtering by resume ID.
    """
    analyses = await get_user_resume_analyses(current_user.id, session)
    return analyses


@router.get("/{analysis_id}", response_model=ResumeAnalysisResponse)
async def retrieve_resume_analysis(
    analysis_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Return a specific analysis result.

    Enforces ownership; raises 404 if the analysis does not belong to the user.
    """
    analysis = await get_resume_analysis(uuid.UUID(str(analysis_id)), current_user.id, session)
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return ResumeAnalysisResponse.from_orm(analysis)


@router.delete(
    "/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_csrf)]
)
async def delete_resume_analysis(
    analysis_id: uuid.UUID,
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Delete the authenticated user's analysis.

    Raises 404 if the analysis does not belong to the user.
    """
    await delete_resume_analysis_service(
        uuid.UUID(str(analysis_id)), current_user.id, session
    )
    return None