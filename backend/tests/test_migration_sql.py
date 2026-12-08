import re
from pathlib import Path

MIGRATION_FILE = Path(__file__).parent.parent / "migrations" / "001_init_schema.sql"
SQL = MIGRATION_FILE.read_text()

EXPECTED_TABLES = [
    "profiles",
    "user_roles",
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


def test_migration_creates_all_approved_tables():
    for table in EXPECTED_TABLES:
        pattern = rf"create table if not exists public\.{table}\b"
        assert re.search(pattern, SQL), f"Table missing from migration: {table}"


def test_migration_enables_rls_on_every_table():
    assert SQL.count("enable row level security") == len(EXPECTED_TABLES)


def test_migration_defines_foreign_keys_to_auth_users():
    assert SQL.count("references auth.users(id) on delete cascade") >= 6


def test_migration_defines_unique_constraints():
    assert "user_skills_unique_user_skill" in SQL
    assert "github_connections_unique_user" in SQL


def test_migration_defines_check_constraints_for_documented_enums():
    assert "check (role in ('student', 'job_seeker'))" in SQL
    assert "check (role in ('user', 'admin'))" in SQL
    assert "check (evidence_type in ('repository_detected', 'assessment_verified'))" in SQL
    assert "check (type in ('mcq', 'coding'))" in SQL
    assert "check (type in ('exercise', 'project'))" in SQL


def test_migration_defines_recommended_indexes():
    expected_indexes = [
        "user_skills_user_id_idx",
        "user_skills_skill_id_idx",
        "github_connections_user_id_idx",
        "repositories_github_connection_id_idx",
        "assessment_attempts_user_id_idx",
        "assessment_attempts_assessment_id_idx",
        "job_descriptions_user_id_idx",
        "gap_analyses_user_id_idx",
        "roadmaps_user_id_idx",
        "roadmap_items_roadmap_id_idx",
    ]
    for index in expected_indexes:
        assert index in SQL, f"Index missing: {index}"


def test_migration_creates_row_level_security_policies():
    assert SQL.count("create policy") >= 30
    assert "profiles_select_own" in SQL
    assert "repositories_select_own" in SQL
    assert "roadmap_items_select_own" in SQL
    assert "opportunities_select_authenticated" in SQL


def test_migration_uses_timestamptz_for_timestamps():
    assert "created_at timestamptz not null default now()" in SQL


def test_no_plaintext_password_storage():
    assert "password" not in SQL.lower()


def test_migration_is_wrapped_in_transaction():
    assert SQL.strip().lower().startswith("begin")
    assert SQL.strip().lower().rstrip().endswith("commit;")
