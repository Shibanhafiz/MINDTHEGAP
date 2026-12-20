import uuid
from datetime import datetime

from sqlalchemy import DateTime, Text, func, LargeBinary, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from .base import Base


class Resume(Base):
    __tablename__ = "resumes"

    id: Mapped[Uuid] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[Uuid] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False
    )
    original_filename: Mapped[str] = mapped_column(Text, nullable=False)
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    file_type: Mapped[str] = mapped_column(Text, nullable=False)
    file_size: Mapped[int] = mapped_column(nullable=False)
    file_data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    extracted_text: Mapped[str] = mapped_column(Text, nullable=True)
    structured_data: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized
    processing_status: Mapped[str] = mapped_column(
        Text, nullable=False, server_default="pending"
    )
    processing_error: Mapped[str] = mapped_column(
        Text, nullable=True
    )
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
        back_populates="resumes"
    )

    resume_rewrites: Mapped[list["ResumeRewrite"]] = relationship(
        back_populates="resume", cascade="all"
    )

    resume_versions: Mapped[list["ResumeVersion"]] = relationship(
        back_populates="resume", cascade="all"
    )

    resume_analyses: Mapped[list["ResumeAnalysis"]] = relationship(
        back_populates="resume", cascade="all"
    )