"""Phase 14 opportunities expansion

Revision ID: 0008_phase14_opportunities
Revises: 0007_phase8_admin_opp_reports
Create Date: 2026-12-17

Extends opportunities for broader categories, work mode, and eligibility while
preserving existing rows.
"""

from alembic import op
import sqlalchemy as sa

revision = "0008_phase14_opportunities"
down_revision = "0007_phase8_admin_opp_reports"
branch_labels = None
depends_on = None

OLD_TYPES = "('internship', 'job', 'entry_level')"
NEW_TYPES = (
    "('internship', 'job', 'entry_level', 'student_program', "
    "'hackathon', 'competition', 'training')"
)


def upgrade() -> None:
    op.drop_constraint("opportunities_type_check", "opportunities", type_="check")
    op.create_check_constraint(
        "opportunities_type_check",
        "opportunities",
        f"opportunity_type in {NEW_TYPES}",
    )
    op.add_column("opportunities", sa.Column("work_mode", sa.Text(), nullable=True))
    op.add_column("opportunities", sa.Column("eligibility", sa.Text(), nullable=True))
    op.create_check_constraint(
        "opportunities_work_mode_check",
        "opportunities",
        "work_mode is null or work_mode in ('remote', 'hybrid', 'onsite')",
    )
    op.create_index("opportunities_work_mode_idx", "opportunities", ["work_mode"])


def downgrade() -> None:
    op.drop_index("opportunities_work_mode_idx", table_name="opportunities")
    op.drop_constraint("opportunities_work_mode_check", "opportunities", type_="check")
    op.drop_column("opportunities", "eligibility")
    op.drop_column("opportunities", "work_mode")
    # Keep downgrade executable if newer categories were added.
    op.execute(
        "UPDATE opportunities SET opportunity_type = 'job' "
        "WHERE opportunity_type NOT IN ('internship', 'job', 'entry_level')"
    )
    op.drop_constraint("opportunities_type_check", "opportunities", type_="check")
    op.create_check_constraint(
        "opportunities_type_check",
        "opportunities",
        f"opportunity_type in {OLD_TYPES}",
    )
