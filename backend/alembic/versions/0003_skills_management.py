"""Add skills management schema

Revision ID: 0003_skills_management
Revises: 0002_auth_sessions
Create Date: 2026-12-09
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0003_skills_management"
down_revision = "0002_auth_sessions"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
NOW = sa.text("now()")


def upgrade() -> None:
    op.create_table(
        "skill_categories",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.UniqueConstraint("name", name="skill_categories_name_key"),
    )

    op.add_column("skills", sa.Column("normalized_name", sa.Text(), nullable=True))
    op.add_column("skills", sa.Column("category_id", UUID, nullable=True))
    op.add_column("skills", sa.Column("description", sa.Text(), nullable=True))
    op.execute("UPDATE skills SET normalized_name = lower(trim(name)) WHERE normalized_name IS NULL")
    op.alter_column("skills", "normalized_name", nullable=False)
    op.create_unique_constraint("skills_normalized_name_key", "skills", ["normalized_name"])
    op.create_foreign_key(
        "skills_category_id_fkey",
        "skills",
        "skill_categories",
        ["category_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("skills_category_id_idx", "skills", ["category_id"])

    op.add_column("user_skills", sa.Column("proficiency_level", sa.Text(), nullable=True))
    op.add_column("user_skills", sa.Column("acquisition_source", sa.Text(), nullable=True))
    op.add_column(
        "user_skills", sa.Column("years_of_experience", sa.Float(), nullable=True)
    )
    op.add_column("user_skills", sa.Column("evidence_url", sa.Text(), nullable=True))
    op.add_column("user_skills", sa.Column("notes", sa.Text(), nullable=True))
    op.add_column(
        "user_skills",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=True,
            server_default=NOW,
        ),
    )
    op.execute(
        "UPDATE user_skills SET proficiency_level = 'beginner', "
        "acquisition_source = 'other' WHERE proficiency_level IS NULL"
    )
    op.alter_column("user_skills", "proficiency_level", nullable=False)
    op.alter_column("user_skills", "acquisition_source", nullable=False)
    op.alter_column("user_skills", "evidence_type", nullable=True)
    op.create_check_constraint(
        "user_skills_proficiency_check",
        "user_skills",
        "proficiency_level in ('beginner', 'intermediate', 'advanced')",
    )
    op.create_check_constraint(
        "user_skills_acquisition_check",
        "user_skills",
        "acquisition_source in ('academic', 'self_learning', 'project', "
        "'internship', 'certification', 'other')",
    )
    op.create_check_constraint(
        "user_skills_years_check",
        "user_skills",
        "years_of_experience is null or years_of_experience >= 0",
    )
    op.create_index("user_skills_proficiency_idx", "user_skills", ["proficiency_level"])


def downgrade() -> None:
    op.drop_index("user_skills_proficiency_idx", table_name="user_skills")
    op.drop_constraint("user_skills_years_check", "user_skills", type_="check")
    op.drop_constraint("user_skills_acquisition_check", "user_skills", type_="check")
    op.drop_constraint("user_skills_proficiency_check", "user_skills", type_="check")
    op.alter_column("user_skills", "evidence_type", nullable=False)
    op.drop_column("user_skills", "updated_at")
    op.drop_column("user_skills", "notes")
    op.drop_column("user_skills", "evidence_url")
    op.drop_column("user_skills", "years_of_experience")
    op.drop_column("user_skills", "acquisition_source")
    op.drop_column("user_skills", "proficiency_level")

    op.drop_index("skills_category_id_idx", table_name="skills")
    op.drop_constraint("skills_category_id_fkey", "skills", type_="foreignkey")
    op.drop_constraint("skills_normalized_name_key", "skills", type_="unique")
    op.drop_column("skills", "description")
    op.drop_column("skills", "category_id")
    op.drop_column("skills", "normalized_name")

    op.drop_table("skill_categories")
