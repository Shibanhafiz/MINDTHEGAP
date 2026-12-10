from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Opportunity, Report, User


class ReportNotFoundError(AppError):
    pass


class ReportValidationError(AppError):
    pass


def _validate_target(session: Session, *, target_type: str, target_id: UUID | None) -> None:
    if target_type == "platform":
        return
    if target_id is None:
        raise ReportValidationError("target_id is required for this report type.")
    if target_type == "opportunity":
        if session.get(Opportunity, target_id) is None:
            raise ReportValidationError("Reported opportunity was not found.")
    elif target_type == "user":
        if session.get(User, target_id) is None:
            raise ReportValidationError("Reported user was not found.")
    elif target_type == "assessment_question":
        from app.models import AssessmentQuestion
        if session.get(AssessmentQuestion, target_id) is None:
            raise ReportValidationError("Reported assessment question was not found.")


def create_report(session: Session, *, reporter_user_id: UUID, payload) -> Report:
    _validate_target(session, target_type=payload.target_type, target_id=payload.target_id)

    # simple duplicate/abuse guard: same reporter + same target + same reason + open/under_review
    stmt = select(Report).where(
        Report.reporter_user_id == reporter_user_id,
        Report.target_type == payload.target_type,
        Report.reason == payload.reason.strip(),
        Report.status.in_(["open", "under_review"]),
    )
    if payload.target_id is None:
        stmt = stmt.where(Report.target_id.is_(None))
    else:
        stmt = stmt.where(Report.target_id == payload.target_id)
    existing = session.scalar(stmt.limit(1))
    if existing:
        raise ReportValidationError("A similar open report already exists.")

    report = Report(
        reporter_user_id=reporter_user_id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason.strip(),
        description=payload.description.strip(),
        status="open",
    )
    session.add(report)
    session.commit()
    session.refresh(report)
    return report


def list_reports(session: Session, *, limit: int = 20, offset: int = 0, status: str | None = None, target_type: str | None = None) -> dict:
    stmt = select(Report).order_by(Report.created_at.desc())
    count_stmt = select(func.count()).select_from(Report)
    if status:
        stmt = stmt.where(Report.status == status)
        count_stmt = count_stmt.where(Report.status == status)
    if target_type:
        stmt = stmt.where(Report.target_type == target_type)
        count_stmt = count_stmt.where(Report.target_type == target_type)
    total = session.scalar(count_stmt) or 0
    items = session.scalars(stmt.limit(limit).offset(offset)).all()
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def get_report(session: Session, report_id: UUID) -> Report:
    report = session.get(Report, report_id)
    if report is None:
        raise ReportNotFoundError("Report not found.")
    return report


def update_report(session: Session, *, report_id: UUID, admin_user_id: UUID, status: str, resolution_note: str | None) -> Report:
    report = get_report(session, report_id)
    report.status = status
    report.resolution_note = resolution_note.strip() if resolution_note else None
    report.updated_at = datetime.now(timezone.utc)
    if status in ("resolved", "dismissed"):
        report.resolved_by = admin_user_id
        report.resolved_at = datetime.now(timezone.utc)
    else:
        report.resolved_by = None
        report.resolved_at = None
    session.commit()
    session.refresh(report)
    return report
