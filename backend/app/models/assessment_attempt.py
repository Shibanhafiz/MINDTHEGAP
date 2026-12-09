import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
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


class AssessmentAttempt(Base):
    __tablename__ = "assessment_attempts"
    __table_args__ = (
        CheckConstraint(
            "difficulty in ('beginner', 'intermediate', 'advanced')",
            name="assessment_attempts_difficulty_check",
        ),
        CheckConstraint(
            "status in ('in_progress', 'submitted')",
            name="assessment_attempts_status_check",
        ),
        CheckConstraint(
            "total_questions > 0", name="assessment_attempts_total_questions_check"
        ),
        CheckConstraint(
            "correct_answers >= 0 and correct_answers <= total_questions",
            name="assessment_attempts_correct_answers_check",
        ),
        CheckConstraint(
            "score_percentage is null or "
            "(score_percentage >= 0 and score_percentage <= 100)",
            name="assessment_attempts_score_check",
        ),
        CheckConstraint(
            "time_taken_seconds is null or time_taken_seconds >= 0",
            name="assessment_attempts_time_check",
        ),
        CheckConstraint(
            "(status = 'in_progress' and submitted_at is null) or "
            "(status = 'submitted' and submitted_at is not null)",
            name="assessment_attempts_status_timestamps_check",
        ),
        Index("assessment_attempts_user_started_idx", "user_id", "started_at"),
        Index(
            "assessment_attempts_active_unique",
            "user_id",
            "skill_id",
            "difficulty",
            unique=True,
            postgresql_where=text("status = 'in_progress'"),
            sqlite_where=text("status = 'in_progress'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False
    )
    difficulty: Mapped[str] = mapped_column(Text, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    correct_answers: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_percentage: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(
        Text, nullable=False, default="in_progress"
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    time_taken_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)

    question_links: Mapped[list["AssessmentAttemptQuestion"]] = relationship(
        back_populates="attempt",
        cascade="all, delete-orphan",
        order_by="AssessmentAttemptQuestion.display_order",
    )
    answers: Mapped[list["AssessmentAttemptAnswer"]] = relationship(
        back_populates="attempt", cascade="all, delete-orphan"
    )


class AssessmentAttemptQuestion(Base):
    __tablename__ = "assessment_attempt_questions"
    __table_args__ = (
        UniqueConstraint(
            "attempt_id",
            "question_id",
            name="assessment_attempt_questions_attempt_question_key",
        ),
        UniqueConstraint(
            "attempt_id",
            "display_order",
            name="assessment_attempt_questions_attempt_order_key",
        ),
        CheckConstraint(
            "display_order >= 1",
            name="assessment_attempt_questions_display_order_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("assessment_attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("assessment_questions.id", ondelete="RESTRICT"), nullable=False
    )
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)

    attempt: Mapped["AssessmentAttempt"] = relationship(back_populates="question_links")
    question: Mapped["AssessmentQuestion"] = relationship(back_populates="attempt_links")


class AssessmentAttemptAnswer(Base):
    __tablename__ = "assessment_attempt_answers"
    __table_args__ = (
        UniqueConstraint(
            "attempt_id",
            "question_id",
            name="assessment_attempt_answers_attempt_question_key",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("assessment_attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("assessment_questions.id", ondelete="RESTRICT"), nullable=False
    )
    selected_option_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("assessment_options.id", ondelete="RESTRICT"), nullable=False
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    answered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    attempt: Mapped["AssessmentAttempt"] = relationship(back_populates="answers")
