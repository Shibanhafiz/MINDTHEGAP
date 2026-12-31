"""Phase 19: Add resume_versions table

Revision ID: 0013_resume_version
Revises: 0012_resume_rewrite
Create Date: 2026-12-19
"""

from alembic import op
import sqlalchemy as sa


revision = "0013_resume_version"
down_revision = "0012_resume_rewrite"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "resume_versions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("resume_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("template", sa.Text(), nullable=True),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column(
            "is_default",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"]),
        sa.CheckConstraint(
            "version_number > 0",
            name="resume_versions_version_check",
        ),
        sa.CheckConstraint(
            "is_default IN (0, 1)",
            name="resume_versions_is_default_check",
        ),
    )
    op.create_index(
        "resume_versions_user_id_idx", "resume_versions", ["user_id"], unique=False
    )
    op.create_index(
        "resume_versions_resume_id_idx", "resume_versions", ["resume_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(
        "resume_versions_resume_id_idx", table_name="resume_versions"
    )
    op.drop_index("resume_versions_user_id_idx", table_name="resume_versions")
    op.drop_table("resume_versions")