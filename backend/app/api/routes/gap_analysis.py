from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.schemas.gap_analysis import GapAnalysisDetail, GapAnalysisSummary, JobAnalysisCreateRequest
from app.services.gap_analysis import (
    GapAnalysisNotFoundError,
    GapAnalysisValidationError,
    create_gap_analysis,
    delete_gap_analysis,
    get_gap_analysis,
    list_gap_analyses,
)

router = APIRouter(tags=["gap-analysis"])


@router.post("/analyze", response_model=GapAnalysisDetail, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_csrf)])
def analyze_job_description(
    payload: JobAnalysisCreateRequest,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return create_gap_analysis(session, current_user.id, payload)
    except GapAnalysisValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("", response_model=list[GapAnalysisSummary])
def list_analyses(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return list_gap_analyses(session, current_user.id, limit=limit, offset=offset)


@router.get("/{analysis_id}", response_model=GapAnalysisDetail)
def get_analysis(
    analysis_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_gap_analysis(session, current_user.id, analysis_id)
    except GapAnalysisNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_csrf)])
def delete_analysis(
    analysis_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        delete_gap_analysis(session, current_user.id, analysis_id)
    except GapAnalysisNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
