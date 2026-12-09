"""Add gap analysis indexes (Phase 7)

Revision ID: 0006_gap_analysis_indexes
Revises: 0005_github_repositories
Create Date: 2026-12-10

The job_descriptions and gap_analyses tables were created by 0001.
This revision adds a missing index used by Phase 7 history/detail lookups.
"""

from alembic import op

revision = "0006_gap_analysis_indexes"
down_revision = "0005_github_repositories"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "gap_analyses_job_description_id_idx",
        "gap_analyses",
        ["job_description_id"],
    )


def downgrade() -> None:
    op.drop_index("gap_analyses_job_description_id_idx", table_name="gap_analyses")
