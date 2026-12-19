"""Phase 18: Add resume_rewrites table

Revision ID: 0012_resume_rewrite
Revises: 0011_resume_analysis
Create Date: 2026-12-19
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import Uuid, Text


revision = "0012_resume_rewrite"
down_revision = "0011_resume_analysis"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "resume_rewrites",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("resume_id", sa.Uuid(), nullable=False),
        sa.Column("job_description_id", sa.Uuid(), nullable=True),
        sa.Column("section", sa.Text(), nullable=False),
        sa.Column("original_content", sa.Text(), nullable=False),
        sa.Column("rewritten_content", sa.Text(), nullable=False),
        sa.Column("job_title", sa.Text(), nullable=True),
        sa.Column("compatibility_score", sa.Float(), nullable=True),
        sa.Column("generation_metadata", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "resume_rewrites_user_id_idx", "resume_rewrites", ["user_id"], unique=False
    )
    op.create_index(
        "resume_rewrites_resume_id_idx", "resume_rewrites", ["resume_id"], unique=False
    )
    op.create_index(
        "resume_rewrites_job_description_id_idx",
        "resume_rewrites",
        ["job_description_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "resume_rewrites_job_description_id_idx", table_name="resume_rewrites"
    )
    op.drop_index("resume_rewrites_resume_id_idx", table_name="resume_rewrites")
    op.drop_index("resume_rewrites_user_id_idx", table_name="resume_rewrites")
    op.drop_table("resume_rewrites")