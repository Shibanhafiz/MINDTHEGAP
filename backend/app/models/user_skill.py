import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from .base import Base


class UserSkill(Base):
    __tablename__ = "user_skills"
    __table_args__ = (
        CheckConstraint(
            "proficiency_level in ('beginner', 'intermediate', 'advanced')",
            name="user_skills_proficiency_check",
        ),
        CheckConstraint(
            "acquisition_source in ('academic', 'self_learning', 'project', "
            "'internship', 'certification', 'other')",
            name="user_skills_acquisition_check",
        ),
        CheckConstraint(
            "years_of_experience is null or years_of_experience >= 0",
            name="user_skills_years_check",
        ),
        CheckConstraint(
            "evidence_type in ('repository_detected', 'assessment_verified')",
            name="user_skills_evidence_type_check",
        ),
        CheckConstraint(
            "confidence is null or (confidence >= 0 and confidence <= 100)",
            name="user_skills_confidence_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True
    )
    proficiency_level: Mapped[str] = mapped_column(Text, nullable=False, default="beginner")
    acquisition_source: Mapped[str] = mapped_column(Text, nullable=False, default="self_learning")
    years_of_experience: Mapped[float | None] = mapped_column(Float, nullable=True)
    evidence_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(Text, nullable=True)
    confidence: Mapped[int | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    user: Mapped["User"] = relationship(back_populates="user_skills")
    skill: Mapped["Skill"] = relationship(back_populates="user_skills")
