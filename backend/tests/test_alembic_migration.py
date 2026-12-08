import re
from pathlib import Path

MIGRATION = (
    Path(__file__).parent.parent
    / "alembic"
    / "versions"
    / "0001_initial_schema.py"
)
SQL = MIGRATION.read_text()

EXPECTED_TABLES = [
    "users",
    "profiles",
    "user_roles",
    "refresh_tokens",
    "skills",
    "user_skills",
    "github_connections",
    "repositories",
    "assessments",
    "assessment_questions",
    "assessment_attempts",
    "job_descriptions",
    "gap_analyses",
    "roadmaps",
    "roadmap_items",
    "opportunities",
]


def test_first_revision_creates_all_application_tables():
    for table in EXPECTED_TABLES:
        assert re.search(rf'op\.create_table\(\s*"{table}"', SQL), table


def test_migration_has_no_supabase_specific_sql():
    assert "auth.users" not in SQL
    assert "auth.uid()" not in SQL
    assert "row level security" not in SQL.lower()


def test_migration_uses_uuid_primary_keys_and_timestamps():
    assert "postgresql.UUID(as_uuid=True)" in SQL
    assert SQL.count("DateTime(timezone=True)") >= len(EXPECTED_TABLES)


def test_migration_defines_identity_unique_constraints():
    assert "users_email_key" in SQL
    assert "user_roles_user_id_key" in SQL
    assert "user_skills_unique_user_skill" in SQL


def test_downgrade_drops_all_tables():
    for table in EXPECTED_TABLES:
        assert f'op.drop_table("{table}")' in SQL
