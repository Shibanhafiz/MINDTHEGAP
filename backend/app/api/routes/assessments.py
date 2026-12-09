import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.core.errors import AppError
from app.schemas.assessment import (
    AnswerSaveRequest,
    AnswerSavedResponse,
    AssessmentCatalogueResponse,
    AssessmentDetailResponse,
    AssessmentSubmitResponse,
    AttemptHistoryResponse,
    AttemptResponse,
    AttemptResultResponse,
    StartAssessmentRequest,
)
from app.services.assessments import (
    AssessmentNotFoundError,
    AssessmentUnavailableError,
    AttemptAlreadySubmittedError,
    AttemptNotFoundError,
    AttemptNotSubmittedError,
    InvalidAttemptAnswerError,
    get_attempt,
    get_catalogue,
    get_result,
    get_skill_assessment,
    list_attempts,
    save_answer,
    start_attempt,
    submit_attempt,
)

router = APIRouter(tags=["assessments"])


@router.get("/catalogue", response_model=AssessmentCatalogueResponse)
def catalogue(session: Session = Depends(get_db_session)):
    return get_catalogue(session)


@router.get("/attempts", response_model=AttemptHistoryResponse)
def attempt_history(
    limit: int = Query(default=10, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return list_attempts(session, current_user.id, limit=limit, offset=offset)


@router.get("/attempts/{attempt_id}", response_model=AttemptResponse)
def read_attempt(
    attempt_id: uuid.UUID,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_attempt(session, current_user.id, attempt_id)
    except AttemptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/attempts/{attempt_id}/result", response_model=AttemptResultResponse)
def read_result(
    attempt_id: uuid.UUID,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_result(session, current_user.id, attempt_id)
    except (AttemptNotFoundError, AssessmentNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except AttemptNotSubmittedError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except AppError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post(
    "/attempts/{attempt_id}/answers",
    response_model=AnswerSavedResponse,
    dependencies=[Depends(require_csrf)],
)
def save_attempt_answer(
    attempt_id: uuid.UUID,
    payload: AnswerSaveRequest,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return save_answer(
            session,
            current_user.id,
            attempt_id,
            payload.question_id,
            payload.selected_option_id,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except InvalidAttemptAnswerError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except AttemptAlreadySubmittedError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post(
    "/attempts/{attempt_id}/submit",
    response_model=AssessmentSubmitResponse,
    dependencies=[Depends(require_csrf)],
)
def submit_assessment(
    attempt_id: uuid.UUID,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return submit_attempt(session, current_user.id, attempt_id)
    except AttemptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except AttemptAlreadySubmittedError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/{skill_id}", response_model=AssessmentDetailResponse)
def assessment_detail(
    skill_id: str,
    session: Session = Depends(get_db_session),
):
    try:
        return get_skill_assessment(session, skill_id)
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post(
    "/{skill_id}/start",
    response_model=AttemptResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def start_assessment(
    skill_id: str,
    payload: StartAssessmentRequest,
    response: Response,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        attempt, created = start_attempt(
            session, current_user.id, skill_id, payload.difficulty
        )
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except AssessmentUnavailableError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    if not created:
        response.status_code = status.HTTP_200_OK
    return attempt
