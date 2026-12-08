"""Create application-owned Neon schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-03
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
NOW = sa.text("now()")
NEW_UUID = sa.text("gen_random_uuid()")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.UniqueConstraint("email", name="users_email_key"),
    )

    op.create_table(
        "profiles",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("institution", sa.Text(), nullable=True),
        sa.Column("department", sa.Text(), nullable=True),
        sa.Column("education_level", sa.Text(), nullable=True),
        sa.Column("current_academic_year", sa.Text(), nullable=True),
        sa.Column("graduation_year", sa.Integer(), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("location", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint("role in ('student', 'job_seeker')", name="profiles_role_check"),
    )

    op.create_table(
        "user_roles",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", name="user_roles_user_id_key"),
        sa.CheckConstraint("role in ('user', 'admin')", name="user_roles_role_check"),
    )
    op.create_index("user_roles_user_id_idx", "user_roles", ["user_id"])

    op.create_table(
        "refresh_tokens",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("refresh_tokens_user_id_idx", "refresh_tokens", ["user_id"])

    op.create_table(
        "skills",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
    )

    op.create_table(
        "user_skills",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("skill_id", UUID, nullable=False),
        sa.Column("evidence_type", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=True),
        sa.Column("confidence", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", "skill_id", name="user_skills_unique_user_skill"),
        sa.CheckConstraint(
            "evidence_type in ('repository_detected', 'assessment_verified')",
            name="user_skills_evidence_type_check",
        ),
        sa.CheckConstraint(
            "confidence is null or (confidence >= 0 and confidence <= 100)",
            name="user_skills_confidence_check",
        ),
    )
    op.create_index("user_skills_user_id_idx", "user_skills", ["user_id"])
    op.create_index("user_skills_skill_id_idx", "user_skills", ["skill_id"])

    op.create_table(
        "github_connections",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("github_username", sa.Text(), nullable=False),
        sa.Column("access_token_encrypted", sa.Text(), nullable=False),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", name="github_connections_unique_user"),
    )
    op.create_index("github_connections_user_id_idx", "github_connections", ["user_id"])

    op.create_table(
        "repositories",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("github_connection_id", UUID, nullable=False),
        sa.Column("github_repo_id", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("language", sa.Text(), nullable=True),
        sa.Column("stargazers_count", sa.Integer(), nullable=True),
        sa.Column("forks_count", sa.Integer(), nullable=True),
        sa.Column("updated_at_github", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_selected", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(
            ["github_connection_id"], ["github_connections.id"], ondelete="CASCADE"
        ),
    )
    op.create_index(
        "repositories_github_connection_id_idx", "repositories", ["github_connection_id"]
    )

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
        sa.ForeignKeyConstraint(["assessment_id"], ["assessments.id"], ondelete="CASCADE"),
    )
    op.create_index("assessment_attempts_user_id_idx", "assessment_attempts", ["user_id"])
    op.create_index(
        "assessment_attempts_assessment_id_idx", "assessment_attempts", ["assessment_id"]
    )

    op.create_table(
        "job_descriptions",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("company", sa.Text(), nullable=True),
        sa.Column("raw_text", sa.Text(), nullable=False),
        sa.Column("extracted_skills", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("job_descriptions_user_id_idx", "job_descriptions", ["user_id"])

    op.create_table(
        "gap_analyses",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("job_description_id", UUID, nullable=False),
        sa.Column("results", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["job_description_id"], ["job_descriptions.id"], ondelete="CASCADE"
        ),
    )
    op.create_index("gap_analyses_user_id_idx", "gap_analyses", ["user_id"])

    op.create_table(
        "roadmaps",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("gap_analysis_id", UUID, nullable=True),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["gap_analysis_id"], ["gap_analyses.id"], ondelete="SET NULL"
        ),
    )
    op.create_index("roadmaps_user_id_idx", "roadmaps", ["user_id"])

    op.create_table(
        "roadmap_items",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("roadmap_id", UUID, nullable=False),
        sa.Column("milestone", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("order_index", sa.Integer(), nullable=False),
        sa.Column("is_completed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["roadmap_id"], ["roadmaps.id"], ondelete="CASCADE"),
        sa.CheckConstraint("type in ('exercise', 'project')", name="roadmap_items_type_check"),
    )
    op.create_index("roadmap_items_roadmap_id_idx", "roadmap_items", ["roadmap_id"])

    op.create_table(
        "opportunities",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("company", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("skills_required", postgresql.JSONB(), nullable=True),
        sa.Column("location", sa.Text(), nullable=True),
        sa.Column("application_url", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_by", UUID, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="CASCADE"),
    )


def downgrade() -> None:
    op.drop_table("opportunities")
    op.drop_table("roadmap_items")
    op.drop_table("roadmaps")
    op.drop_table("gap_analyses")
    op.drop_table("job_descriptions")
    op.drop_table("assessment_attempts")
    op.drop_table("assessment_questions")
    op.drop_table("assessments")
    op.drop_table("repositories")
    op.drop_table("github_connections")
    op.drop_table("user_skills")
    op.drop_table("skills")
    op.drop_table("refresh_tokens")
    op.drop_table("user_roles")
    op.drop_table("profiles")
    op.drop_table("users")
