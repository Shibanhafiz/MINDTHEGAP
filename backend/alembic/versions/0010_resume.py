"""Phase 16: Add resumes table

Revision ID: 0010_resume

Revises: 0009_phase14_roadmaps
Create Date: 2026-12-18

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import LargeBinary


revision = "0010_resume"
down_revision = "0009_phase14_roadmaps"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "resumes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("original_filename", sa.Text(), nullable=False),
        sa.Column("display_name", sa.Text(), nullable=False),
        sa.Column("file_type", sa.Text(), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column("file_data", LargeBinary(), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=True),
        sa.Column("structured_data", sa.Text(), nullable=True),
        sa.Column(
            "processing_status",
            sa.Text(),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("processing_error", sa.Text(), nullable=True),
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
            onupdate=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "resumes_user_id_idx", "resumes", ["user_id"], unique=False
    )
    op.create_unique_constraint(
        "resumes_user_original_filename_key",
        "resumes",
        ["user_id", "original_filename"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "resumes_user_original_filename_key", "resumes", type_="unique"
    )
    op.drop_index("resumes_user_id_idx", table_name="resumes")
    op.drop_table("resumes")