"""Phase 19: Add resume_versions table

Revision ID: 0013_resume_version
Revises: 0012_resume_rewrite
Create Date: 2026-12-19
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import Uuid, Text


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
        sa.Column("is_default", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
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