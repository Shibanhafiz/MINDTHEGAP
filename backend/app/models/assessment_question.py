import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from .base import Base


class AssessmentQuestion(Base):
    __tablename__ = "assessment_questions"
    __table_args__ = (
        UniqueConstraint(
            "skill_id",
            "difficulty",
            "question_text",
            name="assessment_questions_skill_difficulty_text_key",
        ),
        CheckConstraint(
            "difficulty in ('beginner', 'intermediate', 'advanced')",
            name="assessment_questions_difficulty_check",
        ),
        Index(
            "assessment_questions_skill_difficulty_idx",
            "skill_id",
            "difficulty",
            "is_active",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False
    )
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    options: Mapped[list["AssessmentOption"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="AssessmentOption.display_order",
    )
    attempt_links: Mapped[list["AssessmentAttemptQuestion"]] = relationship(
        back_populates="question"
    )

    skill: Mapped["Skill"] = relationship("Skill")


class AssessmentOption(Base):
    __tablename__ = "assessment_options"
    __table_args__ = (
        UniqueConstraint(
            "question_id", "display_order", name="assessment_options_question_order_key"
        ),
        CheckConstraint(
            "display_order >= 1", name="assessment_options_display_order_check"
        ),
        Index("assessment_options_question_id_idx", "question_id"),
        Index(
            "assessment_options_one_correct_idx",
            "question_id",
            unique=True,
            postgresql_where=text("is_correct"),
            sqlite_where=text("is_correct = 1"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("assessment_questions.id", ondelete="CASCADE"),
        nullable=False,
    )
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    question: Mapped["AssessmentQuestion"] = relationship(back_populates="options")
