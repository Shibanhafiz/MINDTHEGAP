"""Phase 17: Add resume_analyses table

Revision ID: 0011_resume_analysis
Revises: 0010_resume
Create Date: 2026-12-18

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import Uuid


revision = "0011_resume_analysis"
down_revision = "0010_resume"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "resume_analyses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("resume_id", sa.Uuid(), nullable=False),
        sa.Column("job_description_id", sa.Uuid(), nullable=True),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column(
            "compatibility_score",
            sa.Float(),
            nullable=True,
        ),
        sa.Column(
            "score_breakdown",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "skill_matches",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "keyword_analysis",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "resume_strengths",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "improvement_recommendations",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "analysis_metadata",
            sa.Text(),
            nullable=True,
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
            onupdate=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "resume_analyses_user_id_idx", "resume_analyses", ["user_id"], unique=False
    )
    op.create_index(
        "resume_analyses_resume_id_idx", "resume_analyses", ["resume_id"], unique=False
    )
    op.create_index(
        "resume_analyses_job_description_id_idx",
        "resume_analyses",
        ["job_description_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "resume_analyses_job_description_id_idx",
        table_name="resume_analyses",
    )
    op.drop_index(
        "resume_analyses_resume_id_idx", table_name="resume_analyses"
    )
    op.drop_index("resume_analyses_user_id_idx", table_name="resume_analyses")
    op.drop_table("resume_analyses")