"""Phase 18: Add resume_rewrites table

Revision ID: 0012_resume_rewrite
Revises: 0011_resume_analysis
Create Date: 2026-12-19
"""

from alembic import op
import sqlalchemy as sa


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
        sa.ForeignKeyConstraint(["job_description_id"], ["job_descriptions.id"]),
        sa.CheckConstraint(
            "section IN ('professional_summary', 'work_experience', 'project_descriptions', 'skills', 'achievements', 'certifications_education')",
            name="resume_rewrites_section_check",
        ),
        sa.CheckConstraint(
            "compatibility_score IS NULL OR (compatibility_score >= 0 and compatibility_score <= 100)",
            name="resume_rewrites_score_check",
        ),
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