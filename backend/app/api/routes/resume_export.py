import json
import base64
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.responses import StreamingResponse

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.models import Resume, ResumeVersion, User
from app.schemas.resume_version import ResumeVersionCreate
from app.services.resume_export import generate_docx, generate_pdf, generate_pdf_html
from app.services.resume import get_resume

router = APIRouter(tags=["resume-export"])


@router.post("/export/docx", status_code=200, dependencies=[Depends(require_csrf)])
async def export_docx(
    resume_id: str,
    template: str = "professional",
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as DOCX document.

    Generates a professional DOCX file using python-docx with template-specific styling.
    """
    # Verify ownership
    resume = await get_resume(uuid.UUID(resume_id), current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    # Get the latest version or use current resume data
    stmt = select(ResumeVersion).where(ResumeVersion.resume_id == uuid.UUID(resume_id)).order_by(
        ResumeVersion.version_number.desc()
    )
    result = session.execute(stmt)
    version = result.scalar_one_or_none()

    if version:
        content = _parse_resume_content(version.content)
    else:
        # Use resume extracted text/structured data
        content = {}

    # Generate DOCX
    buf = generate_docx(content, template)

    filename = f"resume-{datetime.utcnow().strftime('%Y%m%d')}.docx"

    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/export/pdf", status_code=200, dependencies=[Depends(require_csrf)])
async def export_pdf(
    resume_id: str,
    template: str = "professional",
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as PDF document.

    Generates a genuine PDF file using ReportLab with template-specific styling.
    The PDF includes A4 page size, proper margins, professional typography,
    multi-page support, and correct page breaks.
    """
    # Verify ownership
    resume = await get_resume(uuid.UUID(resume_id), current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    # Get the latest version or use current resume data
    stmt = select(ResumeVersion).where(ResumeVersion.resume_id == uuid.UUID(resume_id)).order_by(
        ResumeVersion.version_number.desc()
    )
    result = session.execute(stmt)
    version = result.scalar_one_or_none()

    if version:
        content = _parse_resume_content(version.content)
    else:
        # Use resume extracted text/structured data
        content = {}

    # Generate PDF
    buf = generate_pdf(content, template)

    filename = f"resume-{datetime.utcnow().strftime('%Y%m%d')}.pdf"

    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _parse_resume_content(content: str) -> dict:
    """Parse the resume version content (JSON string) into a dict."""
    try:
        return json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return {}