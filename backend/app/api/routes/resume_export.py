import json
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session
from starlette.responses import StreamingResponse

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.models import ResumeVersion
from app.services.resume import get_resume
from app.services.resume_export import generate_docx, generate_pdf, generate_pdf_html
from app.services.resume_version import get_user_version

router = APIRouter(tags=["resume-export"])
preview_router = APIRouter(tags=["resume-preview"])
export_alias_router = APIRouter(tags=["resume-export"])

ALLOWED_TEMPLATES = {"professional", "modern", "minimal"}


def _parse_uuid(value: str, label: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"Invalid {label}.")


def _normalize_template(template: str | None) -> str:
    value = (template or "professional").strip().lower()
    if value not in ALLOWED_TEMPLATES:
        raise HTTPException(status_code=400, detail="Invalid template.")
    return value


def _parse_resume_content(content: str) -> dict:
    """Parse the resume version content (JSON string) into a dict."""
    try:
        parsed = json.loads(content)
        return parsed if isinstance(parsed, dict) else {}
    except (json.JSONDecodeError, TypeError):
        return {}


def _latest_version_content(session: Session, resume_id: uuid.UUID) -> dict:
    try:
        stmt = (
            select(ResumeVersion)
            .where(ResumeVersion.resume_id == resume_id)
            .order_by(ResumeVersion.version_number.desc(), ResumeVersion.created_at.desc())
            .limit(1)
        )
        version = session.execute(stmt).scalars().first()
    except (ProgrammingError, OperationalError) as exc:
        # Missing table/migration (e.g. resume_versions not applied) should be explicit.
        raise HTTPException(
            status_code=503,
            detail="Resume version storage is unavailable. Apply required resume migrations.",
        ) from exc
    if not version:
        return {}
    return _parse_resume_content(version.content)


def _version_content_for_export(
    session: Session,
    *,
    resume_id: uuid.UUID,
    user_id: uuid.UUID,
    version_id: str | None,
) -> dict:
    """Return content for export/preview.

    When version_id is provided, load that owned version (and ensure it belongs to the resume).
    Otherwise fall back to the latest saved version for the resume.
    """
    if version_id is None or not str(version_id).strip():
        return _latest_version_content(session, resume_id)

    parsed_version_id = _parse_uuid(version_id, "version_id")
    try:
        version = get_user_version(session, parsed_version_id, user_id)
    except (ProgrammingError, OperationalError) as exc:
        raise HTTPException(
            status_code=503,
            detail="Resume version storage is unavailable. Apply required resume migrations.",
        ) from exc
    if version is None or version.resume_id != resume_id:
        raise HTTPException(status_code=404, detail="Resume version not found.")
    return _parse_resume_content(version.content)


async def _export_params(
    request: Request,
    resume_id: str | None,
    template: str | None,
    body: dict[str, Any] | None,
    version_id: str | None = None,
) -> tuple[str, str, str | None]:
    payload = body if isinstance(body, dict) else {}
    # Some clients send JSON body; others use query params.
    if not payload:
        content_type = (request.headers.get("content-type") or "").lower()
        if "application/json" in content_type:
            try:
                parsed = await request.json()
                if isinstance(parsed, dict):
                    payload = parsed
            except Exception:
                payload = {}

    resolved_resume_id = payload.get("resume_id", resume_id)
    resolved_template = payload.get("template", template)
    resolved_version_id = payload.get("version_id", version_id)
    if not isinstance(resolved_resume_id, str) or not resolved_resume_id.strip():
        raise HTTPException(status_code=400, detail="resume_id is required.")
    if resolved_template is not None and not isinstance(resolved_template, str):
        raise HTTPException(status_code=400, detail="Invalid template.")
    if resolved_version_id is not None and not isinstance(resolved_version_id, str):
        raise HTTPException(status_code=400, detail="Invalid version_id.")
    return resolved_resume_id, _normalize_template(resolved_template), (resolved_version_id.strip() if isinstance(resolved_version_id, str) and resolved_version_id.strip() else None)


async def _export_docx_response(
    *,
    request: Request,
    resume_id: str | None,
    template: str | None,
    version_id: str | None,
    body: dict[str, Any] | None,
    current_user: object,
    session: Session,
) -> StreamingResponse:
    resolved_resume_id, resolved_template, resolved_version_id = await _export_params(request, resume_id, template, body, version_id)
    resume_uuid = _parse_uuid(resolved_resume_id, "resume_id")
    resume = await get_resume(resume_uuid, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    content = _version_content_for_export(
        session,
        resume_id=resume_uuid,
        user_id=uuid.UUID(str(current_user.id)),
        version_id=resolved_version_id,
    )
    buf = generate_docx(content, resolved_template)
    filename = f"resume-{datetime.utcnow().strftime('%Y%m%d')}.docx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


async def _export_pdf_response(
    *,
    request: Request,
    resume_id: str | None,
    template: str | None,
    version_id: str | None,
    body: dict[str, Any] | None,
    current_user: object,
    session: Session,
) -> StreamingResponse:
    resolved_resume_id, resolved_template, resolved_version_id = await _export_params(request, resume_id, template, body, version_id)
    resume_uuid = _parse_uuid(resolved_resume_id, "resume_id")
    resume = await get_resume(resume_uuid, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    content = _version_content_for_export(
        session,
        resume_id=resume_uuid,
        user_id=uuid.UUID(str(current_user.id)),
        version_id=resolved_version_id,
    )
    buf = generate_pdf(content, resolved_template)
    filename = f"resume-{datetime.utcnow().strftime('%Y%m%d')}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/export/docx", status_code=200, dependencies=[Depends(require_csrf)])
async def export_docx(
    request: Request,
    resume_id: str | None = Query(default=None),
    template: str | None = Query(default="professional"),
    version_id: str | None = Query(default=None),
    body: dict[str, Any] | None = Body(default=None),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as DOCX document."""
    return await _export_docx_response(
        request=request,
        resume_id=resume_id,
        template=template,
        version_id=version_id,
        body=body,
        current_user=current_user,
        session=session,
    )


@router.post("/export/pdf", status_code=200, dependencies=[Depends(require_csrf)])
async def export_pdf(
    request: Request,
    resume_id: str | None = Query(default=None),
    template: str | None = Query(default="professional"),
    version_id: str | None = Query(default=None),
    body: dict[str, Any] | None = Body(default=None),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as PDF document."""
    return await _export_pdf_response(
        request=request,
        resume_id=resume_id,
        template=template,
        version_id=version_id,
        body=body,
        current_user=current_user,
        session=session,
    )


# Compatibility aliases for existing ResumeEditor frontend calls.
@export_alias_router.post("/resume-export-docx", status_code=200, dependencies=[Depends(require_csrf)])
async def export_docx_alias(
    request: Request,
    resume_id: str | None = Query(default=None),
    template: str | None = Query(default="professional"),
    version_id: str | None = Query(default=None),
    body: dict[str, Any] | None = Body(default=None),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return await _export_docx_response(
        request=request,
        resume_id=resume_id,
        template=template,
        version_id=version_id,
        body=body,
        current_user=current_user,
        session=session,
    )


@export_alias_router.post("/resume-export-pdf", status_code=200, dependencies=[Depends(require_csrf)])
async def export_pdf_alias(
    request: Request,
    resume_id: str | None = Query(default=None),
    template: str | None = Query(default="professional"),
    version_id: str | None = Query(default=None),
    body: dict[str, Any] | None = Body(default=None),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return await _export_pdf_response(
        request=request,
        resume_id=resume_id,
        template=template,
        version_id=version_id,
        body=body,
        current_user=current_user,
        session=session,
    )


@preview_router.get("")
async def preview_resume(
    resume_id: str = Query(..., description="Resume ID"),
    template: str = Query(default="professional"),
    version_id: str | None = Query(default=None, description="Optional saved version to preview"),
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Return HTML/CSS preview for a resume using selected/latest saved version content.

    Ownership is enforced. Returns real rendered preview from stored version data;
    when no version exists, returns an empty-state preview.
    """
    resume_uuid = _parse_uuid(resume_id, "resume_id")
    resolved_template = _normalize_template(template)
    resume = await get_resume(resume_uuid, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    content = _version_content_for_export(
        session,
        resume_id=resume_uuid,
        user_id=uuid.UUID(str(current_user.id)),
        version_id=version_id,
    )
    preview = generate_pdf_html(content, resolved_template)
    return {"html": preview.get("html", ""), "css": preview.get("css", ""), "template": resolved_template}