import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Text, func, Uuid, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base


class ResumeVersion(Base):
    __tablename__ = "resume_versions"

    id: Mapped[Uuid] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[Uuid] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False, index=True
    )
    resume_id: Mapped[Uuid] = mapped_column(
        Uuid, ForeignKey("resumes.id"), nullable=False
    )
    name: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # User-friendly version name
    description: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # Optional description
    content: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # The edited resume content (structured representation)
    template: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # Template used for export (professional, modern, minimal)
    version_number: Mapped[int] = mapped_column(
        nullable=False
    )  # For version ordering
    is_default: Mapped[bool] = mapped_column(
        nullable=False, server_default="0"
    )  # Whether this is the default version
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    user: Mapped["User"] = relationship(
        back_populates="resume_versions"
    )
    resume: Mapped["Resume"] = relationship(
        back_populates="resume_versions"
    )

    __table_args__ = (
        CheckConstraint(
            "version_number > 0",
            name="resume_versions_version_check",
        ),
        CheckConstraint(
            "is_default IN (0, 1)",
            name="resume_versions_is_default_check",
        ),
    )