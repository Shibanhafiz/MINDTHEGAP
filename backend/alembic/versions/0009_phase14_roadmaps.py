"""Phase 14 personalized learning roadmaps

Revision ID: 0009_phase14_roadmaps
Revises: 0008_phase14_opportunities
Create Date: 2026-12-17

Extends the existing roadmaps and roadmap_items tables in place (from 0001)
with snapshot metadata, gap-analysis links, and deterministic step fields.
Existing rows are preserved.
"""

from alembic import op
import sqlalchemy as sa

revision = "0009_phase14_roadmaps"
down_revision = "0008_phase14_opportunities"
branch_labels = None
depends_on = None

NOW = sa.text("now()")


def upgrade() -> None:
    op.add_column(
        "roadmaps",
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
    )
    op.add_column("roadmaps", sa.Column("job_title", sa.Text(), nullable=True))
    op.add_column("roadmaps", sa.Column("company", sa.Text(), nullable=True))
    op.create_index("roadmaps_gap_analysis_id_idx", "roadmaps", ["gap_analysis_id"])
    op.create_unique_constraint(
        "roadmaps_user_gap_key", "roadmaps", ["user_id", "gap_analysis_id"]
    )

    op.drop_constraint("roadmap_items_type_check", "roadmap_items", type_="check")
    op.create_check_constraint(
        "roadmap_items_type_check",
        "roadmap_items",
        "type in ('learning', 'practice', 'project', 'verification', 'exercise')",
    )
    op.add_column("roadmap_items", sa.Column("skill_id", sa.Uuid(), nullable=True))
    op.add_column("roadmap_items", sa.Column("skill_name", sa.Text(), nullable=True))
    op.add_column("roadmap_items", sa.Column("requirement_type", sa.Text(), nullable=True))
    op.add_column(
        "roadmap_items",
        sa.Column("priority", sa.Text(), nullable=False, server_default="medium"),
    )
    op.add_column("roadmap_items", sa.Column("why_it_matters", sa.Text(), nullable=True))
    op.add_column("roadmap_items", sa.Column("recommended_action", sa.Text(), nullable=True))
    op.create_foreign_key(
        "roadmap_items_skill_id_fkey",
        "roadmap_items",
        "skills",
        ["skill_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_check_constraint(
        "roadmap_items_priority_check",
        "roadmap_items",
        "priority in ('high', 'medium', 'low')",
    )
    op.create_check_constraint(
        "roadmap_items_requirement_type_check",
        "roadmap_items",
        "requirement_type is null or requirement_type in ('required', 'preferred')",
    )
    op.create_unique_constraint(
        "roadmap_items_roadmap_order_key", "roadmap_items", ["roadmap_id", "order_index"]
    )


def downgrade() -> None:
    op.drop_constraint("roadmap_items_roadmap_order_key", "roadmap_items", type_="unique")
    op.drop_constraint(
        "roadmap_items_requirement_type_check", "roadmap_items", type_="check"
    )
    op.drop_constraint("roadmap_items_priority_check", "roadmap_items", type_="check")
    op.drop_constraint("roadmap_items_skill_id_fkey", "roadmap_items", type_="foreignkey")
    op.drop_column("roadmap_items", "recommended_action")
    op.drop_column("roadmap_items", "why_it_matters")
    op.drop_column("roadmap_items", "priority")
    op.drop_column("roadmap_items", "requirement_type")
    op.drop_column("roadmap_items", "skill_name")
    op.drop_column("roadmap_items", "skill_id")
    op.drop_constraint("roadmap_items_type_check", "roadmap_items", type_="check")
    op.execute(
        "UPDATE roadmap_items SET type = 'exercise' "
        "WHERE type NOT IN ('exercise', 'project')"
    )
    op.create_check_constraint(
        "roadmap_items_type_check",
        "roadmap_items",
        "type in ('exercise', 'project')",
    )

    op.drop_constraint("roadmaps_user_gap_key", "roadmaps", type_="unique")
    op.drop_index("roadmaps_gap_analysis_id_idx", table_name="roadmaps")
    op.drop_column("roadmaps", "company")
    op.drop_column("roadmaps", "job_title")
    op.drop_column("roadmaps", "updated_at")
