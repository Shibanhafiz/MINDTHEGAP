"""Add GitHub repository analysis module (Phase 6)

Revision ID: 0005_github_repositories
Revises: 0004_skill_assessments
Create Date: 2026-12-09

Adds normalized tables for public GitHub repository analysis:
github_repositories, repository_analyses, repository_languages,
repository_technologies and repository_files. The schema never touches
existing tables or data.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_github_repositories"
down_revision = "0004_skill_assessments"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
NOW = sa.text("now()")
NEW_UUID = sa.text("gen_random_uuid()")


def upgrade() -> None:
    op.create_table(
        "github_repositories",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("github_owner", sa.Text(), nullable=False),
        sa.Column("repository_name", sa.Text(), nullable=False),
        sa.Column("repository_url", sa.Text(), nullable=False),
        sa.Column("github_repository_id", sa.Integer(), nullable=False),
        sa.Column("default_branch", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("primary_language", sa.Text(), nullable=True),
        sa.Column("stars_count", sa.Integer(), nullable=True),
        sa.Column("forks_count", sa.Integer(), nullable=True),
        sa.Column("open_issues_count", sa.Integer(), nullable=True),
        sa.Column("repository_size", sa.Integer(), nullable=True),
        sa.Column(
            "visibility", sa.Text(), nullable=False, server_default=sa.text("'public'")
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "user_id", "github_repository_id", name="github_repositories_user_repo_key"
        ),
        sa.UniqueConstraint(
            "user_id", "repository_url", name="github_repositories_user_url_key"
        ),
    )
    op.create_index(
        "github_repositories_user_id_idx", "github_repositories", ["user_id"]
    )

    op.create_table(
        "repository_analyses",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("repository_id", UUID, nullable=False),
        sa.Column(
            "status", sa.Text(), nullable=False, server_default=sa.text("'completed'")
        ),
        sa.Column("analysis_version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column(
            "analyzed_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_code", sa.Text(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("readme_summary", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["repository_id"], ["github_repositories.id"], ondelete="CASCADE"
        ),
        sa.CheckConstraint(
            "status in ('completed', 'failed')",
            name="repository_analyses_status_check",
        ),
        sa.CheckConstraint(
            "status = 'completed' or error_code is not null",
            name="repository_analyses_status_error_check",
        ),
    )

    op.create_table(
        "repository_languages",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("analysis_id", UUID, nullable=False),
        sa.Column("language_name", sa.Text(), nullable=False),
        sa.Column("bytes_count", sa.Integer(), nullable=False),
        sa.Column("percentage", sa.Float(), nullable=False),
        sa.ForeignKeyConstraint(
            ["analysis_id"], ["repository_analyses.id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint(
            "analysis_id", "language_name", name="repository_languages_analysis_name_key"
        ),
        sa.CheckConstraint(
            "bytes_count >= 0", name="repository_languages_bytes_check"
        ),
        sa.CheckConstraint(
            "percentage >= 0 and percentage <= 100",
            name="repository_languages_percentage_check",
        ),
    )
    op.create_index(
        "repository_languages_analysis_idx", "repository_languages", ["analysis_id"]
    )

    op.create_table(
        "repository_technologies",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("analysis_id", UUID, nullable=False),
        sa.Column("skill_id", UUID, nullable=True),
        sa.Column("technology_name", sa.Text(), nullable=False),
        sa.Column("detection_source", sa.String(length=32), nullable=False),
        sa.Column("evidence_description", sa.Text(), nullable=True),
        sa.Column("confidence_level", sa.String(length=16), nullable=False),
        sa.ForeignKeyConstraint(
            ["analysis_id"], ["repository_analyses.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="SET NULL"),
        sa.UniqueConstraint(
            "analysis_id",
            "technology_name",
            name="repository_technologies_analysis_name_key",
        ),
        sa.CheckConstraint(
            "confidence_level in ('strong', 'moderate', 'limited')",
            name="repository_technologies_confidence_check",
        ),
    )
    op.create_index(
        "repository_technologies_analysis_idx",
        "repository_technologies",
        ["analysis_id"],
    )

    op.create_table(
        "repository_files",
        sa.Column("id", UUID, primary_key=True, server_default=NEW_UUID),
        sa.Column("analysis_id", UUID, nullable=False),
        sa.Column("file_path", sa.Text(), nullable=False),
        sa.Column("file_type", sa.String(length=32), nullable=False),
        sa.Column("evidence_category", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(
            ["analysis_id"], ["repository_analyses.id"], ondelete="CASCADE"
        ),
    )
    op.create_index(
        "repository_files_analysis_idx", "repository_files", ["analysis_id"]
    )


def downgrade() -> None:
    op.drop_index("repository_files_analysis_idx", table_name="repository_files")
    op.drop_index(
        "repository_technologies_analysis_idx", table_name="repository_technologies"
    )
    op.drop_index(
        "repository_languages_analysis_idx", table_name="repository_languages"
    )
    op.drop_index("github_repositories_user_id_idx", table_name="github_repositories")
    op.drop_table("repository_files")
    op.drop_table("repository_technologies")
    op.drop_table("repository_languages")
    op.drop_table("repository_analyses")
    op.drop_table("github_repositories")
