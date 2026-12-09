"""Add normalized skill assessment module

Revision ID: 0004_skill_assessments
Revises: 0003_skills_management
Create Date: 2026-12-09

The legacy tables created by 0001 (``assessments``, ``assessment_questions``,
``assessment_attempts``) were unused scaffolding and were verified empty before
this revision was applied. They are replaced by the normalized Phase 5 schema.

Downgrade warning: dropping the Phase 5 tables discards any assessment attempts
and answers created after this revision. The empty legacy scaffolding is
recreated so the schema matches 0003 again, but no Phase 5 data is restored.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_skill_assessments"
down_revision = "0003_skills_management"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
NOW = sa.text("now()")
NEW_UUID = sa.text("gen_random_uuid()")


def upgrade() -> None:
    # Remove the unused assessment scaffolding from 0001. Verified empty.
    op.drop_table("assessment_attempts")
    op.drop_table("assessment_questions")
    op.drop_table("assessments")

    op.create_table(
        "assessment_questions",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("skill_id", UUID, nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("difficulty", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "skill_id",
            "difficulty",
            "question_text",
            name="assessment_questions_skill_difficulty_text_key",
        ),
        sa.CheckConstraint(
            "difficulty in ('beginner', 'intermediate', 'advanced')",
            name="assessment_questions_difficulty_check",
        ),
    )
    op.create_index(
        "assessment_questions_skill_difficulty_idx",
        "assessment_questions",
        ["skill_id", "difficulty", "is_active"],
    )

    op.create_table(
        "assessment_options",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("question_id", UUID, nullable=False),
        sa.Column("option_text", sa.Text(), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.ForeignKeyConstraint(
            ["question_id"], ["assessment_questions.id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint(
            "question_id", "display_order", name="assessment_options_question_order_key"
        ),
        sa.CheckConstraint(
            "display_order >= 1", name="assessment_options_display_order_check"
        ),
    )
    op.create_index(
        "assessment_options_question_id_idx", "assessment_options", ["question_id"]
    )
    op.create_index(
        "assessment_options_one_correct_idx",
        "assessment_options",
        ["question_id"],
        unique=True,
        postgresql_where=sa.text("is_correct"),
    )

    op.create_table(
        "assessment_attempts",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("skill_id", UUID, nullable=False),
        sa.Column("difficulty", sa.Text(), nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column("correct_answers", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("score_percentage", sa.Float(), nullable=True),
        sa.Column(
            "status", sa.Text(), nullable=False, server_default=sa.text("'in_progress'")
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("time_taken_seconds", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "difficulty in ('beginner', 'intermediate', 'advanced')",
            name="assessment_attempts_difficulty_check",
        ),
        sa.CheckConstraint(
            "status in ('in_progress', 'submitted')",
            name="assessment_attempts_status_check",
        ),
        sa.CheckConstraint(
            "total_questions > 0", name="assessment_attempts_total_questions_check"
        ),
        sa.CheckConstraint(
            "correct_answers >= 0 and correct_answers <= total_questions",
            name="assessment_attempts_correct_answers_check",
        ),
        sa.CheckConstraint(
            "score_percentage is null or "
            "(score_percentage >= 0 and score_percentage <= 100)",
            name="assessment_attempts_score_check",
        ),
        sa.CheckConstraint(
            "time_taken_seconds is null or time_taken_seconds >= 0",
            name="assessment_attempts_time_check",
        ),
        sa.CheckConstraint(
            "(status = 'in_progress' and submitted_at is null) or "
            "(status = 'submitted' and submitted_at is not null)",
            name="assessment_attempts_status_timestamps_check",
        ),
    )
    op.create_index(
        "assessment_attempts_user_started_idx",
        "assessment_attempts",
        ["user_id", "started_at"],
    )
    op.create_index(
        "assessment_attempts_active_unique",
        "assessment_attempts",
        ["user_id", "skill_id", "difficulty"],
        unique=True,
        postgresql_where=sa.text("status = 'in_progress'"),
    )

    op.create_table(
        "assessment_attempt_questions",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("attempt_id", UUID, nullable=False),
        sa.Column("question_id", UUID, nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["attempt_id"], ["assessment_attempts.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["question_id"], ["assessment_questions.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint(
            "attempt_id",
            "question_id",
            name="assessment_attempt_questions_attempt_question_key",
        ),
        sa.UniqueConstraint(
            "attempt_id",
            "display_order",
            name="assessment_attempt_questions_attempt_order_key",
        ),
        sa.CheckConstraint(
            "display_order >= 1",
            name="assessment_attempt_questions_display_order_check",
        ),
    )

    op.create_table(
        "assessment_attempt_answers",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("attempt_id", UUID, nullable=False),
        sa.Column("question_id", UUID, nullable=False),
        sa.Column("selected_option_id", UUID, nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(
            ["attempt_id"], ["assessment_attempts.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["question_id"], ["assessment_questions.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["selected_option_id"], ["assessment_options.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint(
            "attempt_id",
            "question_id",
            name="assessment_attempt_answers_attempt_question_key",
        ),
    )


def downgrade() -> None:
    op.drop_table("assessment_attempt_answers")
    op.drop_table("assessment_attempt_questions")
    op.drop_table("assessment_attempts")
    op.drop_table("assessment_options")
    op.drop_table("assessment_questions")

    # Restore the empty legacy scaffolding so the schema matches 0003.
    op.create_table(
        "assessments",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("skill_id", UUID, nullable=False),
        sa.Column("passing_score", sa.Integer(), nullable=False),
        sa.Column("created_by", UUID, nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint("type in ('mcq', 'coding')", name="assessments_type_check"),
        sa.CheckConstraint(
            "passing_score >= 0 and passing_score <= 100",
            name="assessments_passing_score_check",
        ),
    )

    op.create_table(
        "assessment_questions",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("assessment_id", UUID, nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("question_type", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(), nullable=True),
        sa.Column("correct_answer", sa.Text(), nullable=True),
        sa.Column("test_cases", postgresql.JSONB(), nullable=True),
        sa.Column("points", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("order_index", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["assessment_id"], ["assessments.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "question_type in ('mcq', 'coding')", name="assessment_questions_type_check"
        ),
    )

    op.create_table(
        "assessment_attempts",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("assessment_id", UUID, nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("max_score", sa.Integer(), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("answers", postgresql.JSONB(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["assessment_id"], ["assessments.id"], ondelete="CASCADE"
        ),
    )
    op.create_index(
        "assessment_attempts_user_id_idx", "assessment_attempts", ["user_id"]
    )
    op.create_index(
        "assessment_attempts_assessment_id_idx",
        "assessment_attempts",
        ["assessment_id"],
    )
