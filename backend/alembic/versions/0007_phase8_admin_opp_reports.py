"""Phase 8 admin, opportunities, and reports

Revision ID: 0007_phase8_admin_opp_reports
Revises: 0006_gap_analysis_indexes
Create Date: 2026-12-10

Extends users/opportunities for admin workflows and adds reports.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0007_phase8_admin_opp_reports"
down_revision = "0006_gap_analysis_indexes"
branch_labels = None
depends_on = None

NOW = sa.text("now()")
NEW_UUID = sa.text("gen_random_uuid()")


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
    )

    # Extend existing opportunities table (created in 0001).
    op.add_column(
        "opportunities",
        sa.Column("opportunity_type", sa.Text(), nullable=False, server_default="job"),
    )
    op.add_column("opportunities", sa.Column("experience_level", sa.Text(), nullable=True))
    op.add_column(
        "opportunities",
        sa.Column("preferred_skills", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "opportunities",
        sa.Column("application_deadline", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "opportunities",
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "opportunities",
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
    )
    op.create_check_constraint(
        "opportunities_type_check",
        "opportunities",
        "opportunity_type in ('internship', 'job', 'entry_level')",
    )
    op.create_check_constraint(
        "opportunities_experience_level_check",
        "opportunities",
        "experience_level is null or experience_level in ('entry', 'junior', 'mid', 'senior', 'any')",
    )
    op.create_index("opportunities_is_published_idx", "opportunities", ["is_published"])
    op.create_index("opportunities_deadline_idx", "opportunities", ["application_deadline"])
    op.create_index("opportunities_type_idx", "opportunities", ["opportunity_type"])

    op.create_table(
        "reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=NEW_UUID),
        sa.Column("reporter_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("target_type", sa.Text(), nullable=False),
        sa.Column("target_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default="open"),
        sa.Column("resolution_note", sa.Text(), nullable=True),
        sa.Column("resolved_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.ForeignKeyConstraint(["reporter_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["resolved_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(
            "target_type in ('opportunity', 'user', 'assessment_question', 'platform')",
            name="reports_target_type_check",
        ),
        sa.CheckConstraint(
            "status in ('open', 'under_review', 'resolved', 'dismissed')",
            name="reports_status_check",
        ),
        sa.CheckConstraint("length(trim(reason)) > 0", name="reports_reason_not_empty"),
        sa.CheckConstraint("length(trim(description)) > 0", name="reports_description_not_empty"),
    )
    op.create_index("reports_reporter_user_id_idx", "reports", ["reporter_user_id"])
    op.create_index("reports_status_idx", "reports", ["status"])
    op.create_index("reports_target_idx", "reports", ["target_type", "target_id"])
    op.create_index("reports_created_at_idx", "reports", ["created_at"])


def downgrade() -> None:
    op.drop_index("reports_created_at_idx", table_name="reports")
    op.drop_index("reports_target_idx", table_name="reports")
    op.drop_index("reports_status_idx", table_name="reports")
    op.drop_index("reports_reporter_user_id_idx", table_name="reports")
    op.drop_table("reports")

    op.drop_index("opportunities_type_idx", table_name="opportunities")
    op.drop_index("opportunities_deadline_idx", table_name="opportunities")
    op.drop_index("opportunities_is_published_idx", table_name="opportunities")
    op.drop_constraint("opportunities_experience_level_check", "opportunities", type_="check")
    op.drop_constraint("opportunities_type_check", "opportunities", type_="check")
    op.drop_column("opportunities", "updated_at")
    op.drop_column("opportunities", "is_published")
    op.drop_column("opportunities", "application_deadline")
    op.drop_column("opportunities", "preferred_skills")
    op.drop_column("opportunities", "experience_level")
    op.drop_column("opportunities", "opportunity_type")

    op.drop_column("users", "is_active")
