import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Text, func, Uuid, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base


class ResumeRewrite(Base):
    __tablename__ = "resume_rewrites"

    id: Mapped[Uuid] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[Uuid] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False, index=True
    )
    resume_id: Mapped[Uuid] = mapped_column(
        Uuid, ForeignKey("resumes.id"), nullable=False
    )
    job_description_id: Mapped[Uuid | None] = mapped_column(
        Uuid, ForeignKey("job_descriptions.id"), nullable=True, index=True
    )
    section: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # e.g. "professional_summary", "work_experience", "skills"
    original_content: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # Original text before rewriting
    rewritten_content: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # AI-rewritten text
    job_title: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # Target job title
    compatibility_score: Mapped[float | None] = mapped_column(
        nullable=True
    )  # Score from associated analysis
    generation_metadata: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON: provider, model, prompt tokens, etc.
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
        back_populates="resume_rewrites"
    )
    resume: Mapped["Resume"] = relationship(
        back_populates="resume_rewrites"
    )
    job_description: Mapped["JobDescription | None"] = relationship(
        back_populates="resume_rewrites"
    )

    __table_args__ = (
        CheckConstraint(
            "section IN ('professional_summary', 'work_experience', 'project_descriptions', 'skills', 'achievements', 'certifications_education')",
            name="resume_rewrites_section_check",
        ),
        CheckConstraint(
            "compatibility_score IS NULL OR (compatibility_score >= 0 and compatibility_score <= 100)",
            name="resume_rewrites_score_check",
        ),
    )