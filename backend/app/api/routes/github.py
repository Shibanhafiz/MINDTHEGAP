from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.schemas.github import AnalysisDetail, AnalysisHistoryItem, RepositoryAnalyzeRequest, RepositorySummary
from app.services.github.repository_service import (
    RepositoryAccessError,
    RepositoryAnalysisError,
    RepositoryNotFoundError,
    RepositoryRateLimitError,
    analyze_repository,
    delete_repository,
    get_analysis_detail,
    get_repository_detail,
    list_repositories,
    list_repository_analyses,
)
from app.services.github.url_validation import InvalidRepositoryUrlError

router = APIRouter(tags=["github"])


def _handle_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidRepositoryUrlError):
        return HTTPException(status_code=400, detail=str(exc))
    if isinstance(exc, RepositoryNotFoundError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, RepositoryAccessError):
        # private / forbidden
        message = str(exc)
        if "private" in message.lower():
            return HTTPException(status_code=403, detail=message)
        return HTTPException(status_code=403, detail=message)
    if isinstance(exc, RepositoryRateLimitError):
        return HTTPException(status_code=429, detail=str(exc))
    if isinstance(exc, RepositoryAnalysisError):
        return HTTPException(status_code=502, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


@router.post(
    "/repositories/analyze",
    response_model=AnalysisDetail,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def analyze(
    payload: RepositoryAnalyzeRequest,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return analyze_repository(session, current_user.id, payload.repository_url)
    except (
        InvalidRepositoryUrlError,
        RepositoryNotFoundError,
        RepositoryAccessError,
        RepositoryRateLimitError,
        RepositoryAnalysisError,
    ) as exc:
        raise _handle_error(exc)


@router.get("/repositories", response_model=list[RepositorySummary])
def repositories(
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return list_repositories(session, current_user.id, limit=limit, offset=offset)


@router.get("/repositories/{repository_id}", response_model=AnalysisDetail)
def repository_detail(
    repository_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_repository_detail(session, current_user.id, repository_id)
    except RepositoryNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/repositories/{repository_id}/analyses", response_model=list[AnalysisHistoryItem])
def repository_analyses(
    repository_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return list_repository_analyses(session, current_user.id, repository_id)
    except RepositoryNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/analyses/{analysis_id}", response_model=AnalysisDetail)
def analysis_detail(
    analysis_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_analysis_detail(session, current_user.id, analysis_id)
    except RepositoryNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete(
    "/repositories/{repository_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def remove_repository(
    repository_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        delete_repository(session, current_user.id, repository_id)
    except RepositoryNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
