import json
import logging
import uuid
from typing import Optional, List

from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models import User, Resume, ResumeVersion
from app.schemas.resume_version import ResumeVersionCreate, ResumeVersionResponse, ResumeVersionListItem

logger = logging.getLogger(__name__)


def create_resume_version(
    db: Session,
    user_id: uuid.UUID,
    resume_id: uuid.UUID,
    name: str,
    description: Optional[str],
    content: str,
    template: Optional[str],
    version_number: int,
    is_default: bool,
) -> ResumeVersion:
    """Create a new resume version."""
    # Verify ownership
    from sqlalchemy import select as sa_select
    from app.models import Resume
    stmt = sa_select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
    result = db.execute(stmt)
    resume = result.scalar_one_or_none()
    if resume is None:
        raise ValueError("Resume not found or access denied")

    # If marking as default, unset other default versions
    if is_default:
        stmt = sa_select(ResumeVersion).where(
            and_(
                ResumeVersion.resume_id == resume_id,
                ResumeVersion.user_id == user_id,
                ResumeVersion.is_default == 1,
            )
        )
        result = db.execute(stmt)
        existing_defaults = result.scalars().all()
        for v in existing_defaults:
            v.is_default = 0
            db.add(v)

    db_version = ResumeVersion(
        id=uuid.uuid4(),
        user_id=user_id,
        resume_id=resume_id,
        name=name,
        description=description,
        content=content,
        template=template,
        version_number=version_number,
        is_default=1 if is_default else 0,
    )

    db.add(db_version)
    db.commit()
    db.refresh(db_version)

    return db_version


def list_user_versions(
    db: Session,
    user_id: uuid.UUID,
    resume_id: uuid.UUID | None = None,
) -> List[ResumeVersion]:
    """List resume versions for the authenticated user.

    Optionally filter by resume_id (ownership is enforced by the caller/route).
    """
    stmt = select(ResumeVersion).where(ResumeVersion.user_id == user_id)
    if resume_id is not None:
        stmt = stmt.where(ResumeVersion.resume_id == resume_id)
    stmt = stmt.order_by(ResumeVersion.version_number.desc(), ResumeVersion.created_at.desc())
    result = db.execute(stmt)
    return result.scalars().unique().all()


def get_user_version(db: Session, version_id: uuid.UUID, user_id: uuid.UUID) -> Optional[ResumeVersion]:
    """Get a specific version owned by the user."""
    stmt = select(ResumeVersion).where(
        and_(ResumeVersion.id == version_id, ResumeVersion.user_id == user_id)
    )
    result = db.execute(stmt)
    return result.scalar_one_or_none()


def update_resume_version(
    db: Session,
    version_id: uuid.UUID,
    user_id: uuid.UUID,
    name: str,
    description: Optional[str],
    content: str,
    template: Optional[str],
    version_number: int,
    is_default: bool,
) -> Optional[ResumeVersion]:
    """Update an existing resume version."""
    version = get_user_version(db, version_id, user_id)
    if version is None:
        return None

    version.name = name
    version.description = description
    version.content = content
    version.template = template
    version.version_number = version_number
    if is_default:
        # Unset other defaults and set this one
        stmt = select(ResumeVersion).where(
            and_(
                ResumeVersion.resume_id == version.resume_id,
                ResumeVersion.user_id == user_id,
                ResumeVersion.is_default == 1,
                ResumeVersion.id != version_id,
            )
        )
        result = db.execute(stmt)
        for v in result.scalars().all():
            v.is_default = 0
            db.add(v)
        version.is_default = 1
    else:
        version.is_default = 0

    db.add(version)
    db.commit()
    db.refresh(version)

    return version


def delete_resume_version(db: Session, version_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """Delete a resume version. Returns True if deleted."""
    version = get_user_version(db, version_id, user_id)
    if version is None:
        return False

    db.delete(version)
    db.commit()
    return True