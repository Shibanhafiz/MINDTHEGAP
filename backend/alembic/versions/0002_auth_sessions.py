"""Add auth session tracking and profile interests

Revision ID: 0002_auth_sessions
Revises: 0001_initial_schema
Create Date: 2026-12-08
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_auth_sessions"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.add_column(
        "refresh_tokens",
        sa.Column(
            "family_id",
            UUID,
            nullable=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
    )
    op.execute("UPDATE refresh_tokens SET family_id = gen_random_uuid() WHERE family_id IS NULL")
    op.alter_column("refresh_tokens", "family_id", nullable=False)
    op.add_column(
        "refresh_tokens",
        sa.Column("rotated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "refresh_tokens",
        sa.Column("reuse_detected_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("refresh_tokens_family_id_idx", "refresh_tokens", ["family_id"])
    op.create_index(
        "refresh_tokens_token_hash_idx", "refresh_tokens", ["token_hash"], unique=True
    )
    op.add_column("profiles", sa.Column("career_interests", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("profiles", "career_interests")
    op.drop_index("refresh_tokens_token_hash_idx", table_name="refresh_tokens")
    op.drop_index("refresh_tokens_family_id_idx", table_name="refresh_tokens")
    op.drop_column("refresh_tokens", "reuse_detected_at")
    op.drop_column("refresh_tokens", "rotated_at")
    op.drop_column("refresh_tokens", "family_id")
