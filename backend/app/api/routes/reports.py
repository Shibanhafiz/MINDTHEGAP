from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_admin, require_csrf
from app.schemas.report import ReportCreateRequest, ReportListResponse, ReportResponse, ReportUpdateRequest
from app.services.rate_limit import limiter
from app.services.reports import ReportNotFoundError, ReportValidationError, create_report, get_report, list_reports, update_report

router = APIRouter(tags=["reports"])


@router.post("", response_model=ReportResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_csrf)])
def create_report_endpoint(
    payload: ReportCreateRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    current_user=Depends(get_current_user),
):
    client_ip = request.client.host if request.client else "unknown"
    if not limiter.check("report_create", client_ip, 10, 60):
        raise HTTPException(status_code=429, detail="Too many reports submitted. Try again later.")
    try:
        return create_report(session, reporter_user_id=current_user.id, payload=payload)
    except ReportValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/admin", response_model=ReportListResponse, dependencies=[Depends(require_admin)])
def admin_list_reports(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str | None = Query(default=None, pattern="^(open|under_review|resolved|dismissed)$"),
    target_type: str | None = Query(default=None, pattern="^(opportunity|user|assessment_question|platform)$"),
    session: Session = Depends(get_db_session),
):
    return list_reports(session, limit=limit, offset=offset, status=status, target_type=target_type)


@router.get("/admin/{report_id}", response_model=ReportResponse, dependencies=[Depends(require_admin)])
def admin_get_report(report_id: UUID, session: Session = Depends(get_db_session)):
    try:
        return get_report(session, report_id)
    except ReportNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.patch("/admin/{report_id}", response_model=ReportResponse, dependencies=[Depends(require_admin), Depends(require_csrf)])
def admin_update_report(
    report_id: UUID,
    payload: ReportUpdateRequest,
    session: Session = Depends(get_db_session),
    admin=Depends(require_admin),
):
    try:
        return update_report(session, report_id=report_id, admin_user_id=admin.id, status=payload.status, resolution_note=payload.resolution_note)
    except ReportNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
