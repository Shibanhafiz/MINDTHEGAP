"""Resume upload, validation, and text extraction.

Responsibilities:
- Validate uploaded file (extension, MIME signature, size, content).
- Extract text from PDF and DOCX files.
- Create/read/update/delete resume records.
- Enforce user ownership.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from io import BytesIO

from docx import Document as DocxDocument
from fastapi import HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from pdfminer.high_level import extract_text as pdf_extract_text
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.errors import AppError
from app.models import Resume, User


def _open_session(db_session_factory):
    """Accept either a Session or a session factory/callable."""
    if hasattr(db_session_factory, 'execute'):
        return db_session_factory, False
    session = db_session_factory()
    return session, True

# Maximum file size: 5 MB
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB

# Allowed file extensions (case-insensitive)
ALLOWED_EXTENSIONS = {"pdf", "docx"}

# Allowed MIME types (used as hints only; content sniffing takes precedence)
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

# Allowed file content signatures (magic bytes)
PDF_SIGNATURES = {b"%PDF"}
DOCX_SIGNATURES = {
    b"PK\x03\x04",  # Office Open XML (docx is a zip)
}


def _get_extension(filename: str) -> str:
    """Return the lowercased file extension, or empty string if none."""
    if not filename:
        return ""
    return filename.rsplit(".", 1)[-1].lower()


def _validate_extension(filename: str) -> None:
    """Raise HTTPException if the file extension is not allowed."""
    ext = _get_extension(filename)
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file extension: '{ext}'. Allowed: .pdf, .docx",
        )


def _validate_mime_type(content_type: str | None) -> None:
    """Warn if the MIME type does not match; we still proceed based on content sniffing."""
    if content_type and content_type not in ALLOWED_MIME_TYPES:
        # Do not raise; MIME types from browsers are unreliable.
        # We rely on extension + content signature below.
        pass


def _validate_file_signature(file_bytes: bytes) -> str | None:
    """Determine the file type from its starting bytes (magic bytes).

    Returns "pdf" or "docx" if recognized, otherwise None.
    """
    if not file_bytes:
        return None
    # Check PDF
    if file_bytes[:4] in PDF_SIGNATURES:
        return "pdf"
    # Check DOCX (Office Open XML zip format)
    if file_bytes[:4] in DOCX_SIGNATURES:
        return "docx"
    return None


def _extract_pdf_text(file_bytes: bytes) -> str:
    """Extract text from a PDF using pdfminer.

    Raises ValueError if the PDF has no extractable text or is encrypted.
    """
    if not file_bytes:
        raise ValueError("Empty PDF file")

    try:
        text = pdf_extract_text(BytesIO(file_bytes))
    except Exception as exc:
        # Encrypted/corrupt PDFs can raise pdfminer or stdlib exceptions.
        raise ValueError(f"Could not read PDF content: {exc.__class__.__name__}") from exc

    if not text or not text.strip():
        raise ValueError("PDF has no extractable text")

    return text.strip()


def _extract_docx_text(file_bytes: bytes) -> str:
    """Extract text and table content from a DOCX using python-docx.

    Returns combined text from paragraphs and tables.
    """
    if not file_bytes:
        raise ValueError("Empty DOCX file")

    try:
        doc = DocxDocument(BytesIO(file_bytes))
    except Exception as exc:
        # Corrupt/malicious ZIP containers should be a 400, not a 500.
        raise ValueError(f"Corrupt DOCX: {exc.__class__.__name__}") from exc

    parts: list[str] = []

    # Extract paragraphs
    for para in doc.paragraphs:
        if para.text.strip():
            parts.append(para.text.strip())

    # Extract table content
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                if cell.text.strip():
                    parts.append(cell.text.strip())

    combined = "\n\n".join(parts)

    if not combined.strip():
        raise ValueError("DOCX has no extractable text")

    return combined.strip()


def _extract_text(file_bytes: bytes, file_type: str) -> str:
    """Dispatch to the appropriate extraction function based on file type."""
    if file_type == "pdf":
        return _extract_pdf_text(file_bytes)
    if file_type == "docx":
        return _extract_docx_text(file_bytes)
    raise ValueError(f"Unsupported file type: {file_type}")


class ResumeValidationError(AppError):
    """Raised when an uploaded resume fails validation."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ResumeProcessingError(AppError):
    """Raised when resume text extraction fails."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


async def process_resume_upload(
    file: UploadFile,
    user: User,
    db_session_factory,
) -> Resume:
    """Process a resume upload for an authenticated user.

    1. Read and validate the file.
    2. Determine file type from signature.
    3. Extract text.
    4. Create or update the user's resume record.
    5. Return the Resume instance.

    Steps 1-3 are I/O / CPU-bound and run in a threadpool.
    Step 4 uses the synchronous DB session.
    """
    # Read the whole upload into memory
    file_bytes = await file.read()

    # --- Validation ---
    # 1. Size check
    if len(file_bytes) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File too large: {len(file_bytes)} bytes (max {MAX_FILE_BYTES}).",
        )

    # 2. Extension check
    _validate_extension(file.filename or "")

    # 3. MIME type check (informational only; content signature takes precedence)
    _validate_mime_type(file.content_type)

    # 4. Content signature check
    detected_type = _validate_file_signature(file_bytes)
    if detected_type is None:
        raise HTTPException(
            status_code=415,
            detail="Unable to detect file format. The file signature does not match a valid PDF or DOCX.",
        )

    file_type = detected_type

    # 5. Empty document check
    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="Uploaded document is empty.",
        )

    # --- Text extraction (run in threadpool to avoid blocking) ---
    try:
        extracted_text = await run_in_threadpool(
            _extract_text, file_bytes, file_type
        )
    except ValueError as ve:
        # Translate known extraction errors into user-friendly messages
        if "no extractable text" in str(ve).lower():
            raise HTTPException(
                status_code=400,
                detail=str(ve)
                + ". The document may be encrypted, scanned (OCR not supported yet), or corrupted.",
            )
        raise HTTPException(
            status_code=400,
            detail=f"Unable to extract text from the document: {ve}",
        )

    # --- DB operations ---
    factory, should_close = _open_session(db_session_factory)
    try:
        # Check if the user already has a resume; if so, we replace it.
        stmt = select(Resume).where(Resume.user_id == user.id)
        existing = factory.scalar(stmt)

        if existing is not None:
            # Update existing resume
            resume = existing
            resume.original_filename = file.filename or resume.original_filename
            resume.display_name = file.filename or resume.display_name
            resume.file_type = file_type
            resume.file_size = len(file_bytes)
            resume.file_data = file_bytes
            resume.extracted_text = extracted_text
            resume.structured_data = json.dumps(
                _extract_structured_data(extracted_text)
            )
            resume.processing_status = "completed"
            resume.processing_error = None
            resume.updated_at = datetime.now()
        else:
            # Create new resume
            resume = Resume(
                user_id=user.id,
                original_filename=file.filename or "unknown",
                display_name=file.filename or "unknown",
                file_type=file_type,
                file_size=len(file_bytes),
                file_data=file_bytes,
                extracted_text=extracted_text,
                structured_data=json.dumps(_extract_structured_data(extracted_text)),
                processing_status="completed",
            )
        factory.add(resume)

        factory.commit()
        factory.refresh(resume)
        return resume
    except IntegrityError:
        factory.rollback()
        raise HTTPException(
            status_code=409,
            detail="A resume with this name already exists for your account.",
        )
    finally:
        if should_close:
            factory.close()


def _extract_structured_data(extracted_text: str) -> dict:
    """Deterministically extract structured information from resume text.

    Extracts: full_name, email, phone, professional_summary,
    education, skills, projects, work_experience, certifications, achievements.

    Returns a dict with values; missing sections are null or [].
    The extracted original text is preserved alongside.
    """
    if not extracted_text:
        return {
            "full_name": None,
            "email": None,
            "phone": None,
            "professional_summary": None,
            "education": [],
            "skills": [],
            "projects": [],
            "work_experience": [],
            "certifications": [],
            "achievements": [],
        }

    text = extracted_text

    # --- Full name: look for a line that looks like a name early in the doc ---
    # Heuristic: a line with two capitalized words, no surrounding punctuation.
    full_name: str | None = None
    lines = text.split("\n")
    for i, line in enumerate(lines[:20]):  # first 20 lines
        stripped = line.strip()
        if not stripped:
            continue
        # Skip lines that look like contact info or section headers
        skip_keywords = {
            "email",
            "phone",
            "@",
            "www",
            "linkedin",
            "address",
            "street",
            "city",
            "state",
            "zip",
        }
        sl = stripped.lower()
        if any(sl.startswith(k) or " " + k + " " in " " + sl + " " for k in skip_keywords):
            continue
        # Two-word name with both parts starting with capital letters
        parts = stripped.split()
        if len(parts) >= 2:
            if all(p[0].isupper() for p in parts[:2]):
                # Heuristic: if the line is short and has no special chars, treat as name
                if not any(c in stripped for c in "@#$%^&*()[]{}|\/:;'`~\""):
                    full_name = stripped
                    break

    # --- Email ---
    import re
    email: str | None = None
    m = re.search(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}", text)
    if m:
        email = m.group(0)

    # --- Phone ---
    phone: str | None = None
    m = re.search(r"(\+\d{1,3}\s?)?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{4}", text)
    if m:
        phone = m.group(0)

    # --- Professional summary: look for a section header ---
    professional_summary: str | None = None
    summary_keywords = {"professional summary", "summary", "profile", "about me"}
    for i, line in enumerate(lines):
        sl = line.strip().lower()
        if any(sl.startswith(k) or " " + k + " " in " " + sl + " " for k in summary_keywords):
            # Grab the next non-empty line(s) up to 3 lines
            summary_lines: list[str] = []
            for j in range(i + 1, min(i + 4, len(lines))):
                if lines[j].strip():
                    summary_lines.append(lines[j].strip())
            if summary_lines:
                professional_summary = " ".join(summary_lines)
            break

    # --- Education ---
    education: list[str] = []
    edu_keywords = {"education", "education history", "university", "college", "degree"}
    for i, line in enumerate(lines):
        sl = line.strip().lower()
        if any(sl.startswith(k) or " " + k + " " in " " + sl + " " for k in edu_keywords):
            # Collect following lines until next major section or EOF
            edu_lines: list[str] = []
            for j in range(i + 1, len(lines)):
                if lines[j].strip() and not any(
                    s in (lines[j].strip().lower())
                    for s in summary_keywords
                    | {"skills", "projects", "work experience", "certifications", "achievements"}
                ):
                    edu_lines.append(lines[j].strip())
                else:
                    break
            if edu_lines:
                education = edu_lines
            break

    # --- Skills ---
    skills: list[str] = []
    skill_section = False
    skills_lower: list[str] = []
    for line in lines:
        sl = line.strip().lower()
        if sl.startswith("skills") or " " + "skills" + " " in " " + sl + " ":
            skill_section = True
            continue
        if skill_section:
            if not sl:
                # blank line might end the section, but keep going
                skills.append(sl.strip() if sl.strip() else "")
                continue
                # Actually, let's just add non-empty tokens
            if sl and sl not in skills_lower:
                skills_lower.append(sl)
                skills.append(sl.strip())
            # Stop at next major section header heuristic
            if any(sl.startswith(k) for k in ["professional", "education", "experience", "projects", "certifications", "achievements"]):
                break

    # --- Projects ---
    projects: list[str] = []
    proj_section = False
    for line in lines:
        sl = line.strip().lower()
        if sl.startswith("projects") or " " + "projects" + " " in " " + sl + " ":
            proj_section = True
            continue
        if proj_section:
            if not sl:
                continue
            projects.append(sl)
            # Stop at next major section
            if any(sl.startswith(k) for k in ["professional", "education", "skills", "experience", "certifications", "achievements"]):
                if sl and sl[0].istitle() and len(sl.split()) > 1:
                    break

    # --- Work experience ---
    work_experience: list[str] = []
    exp_section = False
    for line in lines:
        sl = line.strip().lower()
        if sl.startswith("work experience") or sl.startswith("experience"):
            exp_section = True
            continue
        if exp_section:
            if not sl:
                continue
            work_experience.append(sl)
            # Stop at next major section
            if any(sl.startswith(k) for k in ["education", "skills", "projects", "certifications", "achievements"]):
                break

    # --- Certifications ---
    certifications: list[str] = []
    cert_section = False
    for line in lines:
        sl = line.strip().lower()
        if sl.startswith("certifications") or sl.startswith("certificates"):
            cert_section = True
            continue
        if cert_section:
            if not sl:
                continue
            certifications.append(sl)
            # Stop at next major section
            if any(sl.startswith(k) for k in ["education", "skills", "projects", "experience", "achievements"]):
                break

    # --- Achievements ---
    achievements: list[str] = []
    achiev_section = False
    for line in lines:
        sl = line.strip().lower()
        # Heuristic: "achievements" or "key achievements" or " accomplishments"
        if sl.startswith("achievements") or " " + "achievements" + " " in " " + sl + " ":
            achiev_section = True
            continue
        if achiev_section:
            if not sl:
                continue
            achievements.append(sl)
            # Stop at next major section
            if any(sl.startswith(k) for k in ["education", "skills", "projects", "experience", "certifications"]):
                break

    return {
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "professional_summary": professional_summary,
        "education": education if education else None,
        "skills": skills if skills else None,
        "projects": projects if projects else None,
        "work_experience": work_experience if work_experience else None,
        "certifications": certifications if certifications else None,
        "achievements": achievements if achievements else None,
    }


async def get_user_resumes(
    user: User, db_session_factory
) -> list[Resume]:
    """Return all resumes for the authenticated user, newest first."""
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = select(Resume).where(Resume.user_id == user.id).order_by(
            Resume.created_at.desc()
        )
        resumes = factory.scalars(stmt).all()
        return resumes
    finally:
        if should_close:
            factory.close()


async def get_resume(
    resume_id: uuid.UUID, user: User, db_session_factory
) -> Resume | None:
    """Return the resume with the given ID if it belongs to the user."""
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id)
        resume = factory.scalar(stmt)
        return resume
    finally:
        if should_close:
            factory.close()


async def delete_user_resume(
    resume_id: uuid.UUID, user: User, db_session_factory
) -> None:
    """Delete the user's resume and its stored content.

    Raises HTTPException 404 if the resume does not belong to the user.
    """
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id)
        resume = factory.scalar(stmt)
        if resume is None:
            raise HTTPException(status_code=404, detail="Resume not found.")
        factory.delete(resume)
        factory.commit()
    finally:
        if should_close:
            factory.close()


async def update_resume_rename(
    resume_id: uuid.UUID, new_display_name: str, user: User, db_session_factory
) -> Resume:
    """Rename the user's resume.

    Raises HTTPException 404 if the resume does not belong to the user.
    """
    factory, should_close = _open_session(db_session_factory)
    try:
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id)
        resume = factory.scalar(stmt)
        if resume is None:
            raise HTTPException(status_code=404, detail="Resume not found.")
        resume.display_name = new_display_name
        resume.updated_at = datetime.now()
        factory.add(resume)
        factory.commit()
        factory.refresh(resume)
        return resume
    finally:
        if should_close:
            factory.close()


# Expose the HTTPException for use in the API routes
import fastapi as _fastapi
HTTPException = _fastapi.HTTPException
