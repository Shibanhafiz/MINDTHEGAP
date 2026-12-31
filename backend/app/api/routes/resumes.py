import os
import uuid
from urllib.parse import quote

from fastapi import APIRouter, UploadFile, Depends, Path, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.services.resume import (
    process_resume_upload,
    get_user_resumes,
    get_resume,
    delete_user_resume,
    update_resume_rename,
)
from app.models import User
from app.schemas.resume import ResumeCreate, ResumeResponse, ResumeUpdate

router = APIRouter(tags=["resumes"])


@router.post(
    "/",
    response_model=ResumeResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
async def create_resume(
    file: UploadFile,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Upload and process a resume (PDF or DOCX).

    - Validates file extension, signature, and size (max 5 MB).
    - Extracts text and structured data.
    - Replaces any existing resume for the user.
    - Returns resume metadata and processing status.
    """
    resume = await process_resume_upload(file, current_user, session)
    return ResumeResponse.from_orm(resume)


@router.get("/", response_model=list[ResumeResponse])
async def list_resumes(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Return the authenticated user's resume list.

    Never returns binary content or file references.
    """
    resumes = await get_user_resumes(current_user, session)
    return resumes


@router.get("/{resume_id}", response_model=ResumeResponse)
async def retrieve_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Return owned resume metadata and extracted content.

    Raises 404 if the resume does not belong to the user.
    """
    resume = await get_resume(resume_id, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")
    return ResumeResponse.from_orm(resume)


@router.patch("/{resume_id}", dependencies=[Depends(require_csrf)])
async def rename_resume(
    resume_id: uuid.UUID,
    new_display_name: str,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Rename the authenticated user's resume.

    Raises 404 if the resume does not belong to the user.
    """
    resume = await update_resume_rename(
        resume_id, new_display_name, current_user, session
    )
    return ResumeResponse.from_orm(resume)


@router.delete(
    "/{resume_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
async def delete_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Delete only the authenticated user's resume and its stored content.

    Raises 404 if the resume does not belong to the user.
    """
    await delete_user_resume(resume_id, current_user, session)
    return None


@router.get("/{resume_id}/download", response_model=None)
async def download_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    """Download the user's original uploaded file.

    Sets a safe Content-Disposition filename.
    Uses the original filename stored in the resume record.
    Prevents cross-user downloads by verifying ownership.
    Returns the original PDF or DOCX document.
    """
    resume = await get_resume(resume_id, current_user, session)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found.")

    # Use the stored original filename; sanitize it
    original = resume.original_filename or "resume"
    # Strip path components and dangerous characters
    safe_name = os.path.basename(original)
    safe_name = "".join(c for c in safe_name if c.isalnum() or c in " ._-").strip() or "resume"
    safe_name = safe_name.replace('"', "").replace("\\", "")

    ext = resume.file_type if resume.file_type in {"pdf", "docx"} else "bin"
    # Preserve existing behavior of appending extension; avoid double extension when already present.
    download_name = safe_name if safe_name.lower().endswith(f".{ext}") else f"{safe_name}.{ext}"
    # ASCII fallback for quoted filename plus RFC 5987 filename* for standards compliance.
    ascii_fallback = "".join(c for c in download_name if 32 <= ord(c) < 127 and c not in {'"', "\\", ";"}).strip() or f"resume.{ext}"
    content_disposition = f"attachment; filename=\"{ascii_fallback}\"; filename*=UTF-8''{quote(download_name)}"

    # Determine content type based on file_type field
    if resume.file_type == "pdf":
        media_type = "application/pdf"
    elif resume.file_type == "docx":
        media_type = (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
    else:
        media_type = "application/octet-stream"

    from fastapi.responses import StreamingResponse

    # Return the original file bytes stored in the resume record
    return StreamingResponse(
        iter([resume.file_data]) if resume.file_data else iter([b""]),
        media_type=media_type,
        headers={"Content-Disposition": content_disposition},
    )