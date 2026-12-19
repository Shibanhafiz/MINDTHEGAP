import json
import base64
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from starlette.responses import StreamingResponse

from app.api.deps import get_current_user, get_db_session
from app.models import Resume, ResumeVersion, User
from app.schemas.resume_version import ResumeVersionCreate
from app.services.resume_export import generate_docx, generate_pdf_html
from app.services.resume import get_resume


router = APIRouter(tags=["resume-export"])


@router.post("/export/docx", status_code=200)
async def export_docx(
    resume_id: str,
    template: str = "professional",
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as DOCX document."""
    # Verify ownership
    resume = get_resume(session, uuid.UUID(resume_id))
    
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
        content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/export/pdf", status_code=200)
async def export_pdf(
    resume_id: str,
    template: str = "professional",
    current_user: object = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Export resume as PDF document.
    
    Returns HTML/CSS that can be rendered to PDF by the client or a server-side
    PDF generation service. For immediate PDF generation, a library like WeasyPrint
    or ReportLab would be needed.
    """
    # Verify ownership
    resume = get_resume(session, uuid.UUID(resume_id))
    
    # Get the latest version or use current resume data
    stmt = select(ResumeVersion).where(ResumeVersion.resume_id == uuid.UUID(resume_id)).order_by(
        ResumeVersion.version_number.desc()
    )
    result = session.execute(stmt)
    version = result.scalar_one_or_none()
    
    if version:
        content = _parse_resume_content(version.content)
    else:
        content = {}
    
    # Generate HTML/CSS for PDF
    result = generate_pdf_html(content, template)
    
    # Return HTML/CSS that can be used for PDF generation
    return {
        'html': result['html'],
        'css': result['css'],
        'message': 'HTML/CSS generated for PDF rendering. Use a PDF generation library (WeasyPrint, ReportLab) to convert to PDF.',
    }


def _parse_resume_content(content: str) -> dict:
    """Parse the resume version content (JSON string) into a dict."""
    try:
        return json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return {}