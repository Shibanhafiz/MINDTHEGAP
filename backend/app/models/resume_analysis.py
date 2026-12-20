import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Text, func, Uuid, LargeBinary, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base


class ResumeAnalysis(Base):
    __tablename__ = "resume_analyses"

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
    title: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # e.g. "Software Engineer" or analysis label
    compatibility_score: Mapped[float | None] = mapped_column(
        nullable=True
    )
    score_breakdown: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized
    skill_matches: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized: skill match details
    keyword_analysis: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized: keyword coverage
    resume_strengths: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized
    improvement_recommendations: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized
    analysis_metadata: Mapped[str] = mapped_column(
        Text, nullable=True
    )  # JSON-serialized: extra info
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
        back_populates="resume_analyses"
    )
    resume: Mapped["Resume"] = relationship(
        back_populates="resume_analyses"
    )
    job_description: Mapped["JobDescription | None"] = relationship(
        back_populates="resume_analyses"
    )

    __table_args__ = (
        CheckConstraint(
            "compatibility_score IS NULL OR (compatibility_score >= 0 and compatibility_score <= 100)",
            name="resume_analyses_score_check",
        ),
    )