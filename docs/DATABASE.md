# Database Design

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md, docs/SRS.md, docs/ARCHITECTURE.md

---

## 1. Overview

The application uses **Neon PostgreSQL**. It owns its user identity in an application `users` table. There is no external auth schema, no `auth.uid()`, and no provider-specific Row-Level Security. Authorization is enforced by the trusted FastAPI backend using the verified user id.

`[VERIFIED]` A previous plain-SQL migration (`backend/migrations/001_init_schema.sql`) exists with Supabase-specific `auth.users` foreign keys and `auth.uid()` policies. It is **historical** and must be superseded by Alembic migrations in Phase 2. No evidence it was ever applied or that user data exists — confirm with the project owner before any data operation.

All timestamps use `timestamptz` with `default now()`. Internal record IDs are UUIDs (`gen_random_uuid()`).

---

## 2. Entity Relationship Diagram (target)

```mermaid
erDiagram
    USERS ||--o| PROFILES : has
    USERS ||--o{ USER_ROLES : has
    USERS ||--o{ REFRESH_TOKENS : has
    USERS ||--o{ USER_SKILLS : owns
    USERS ||--o{ GITHUB_CONNECTIONS : connects
    USERS ||--o{ ASSESSMENT_ATTEMPTS : takes
    USERS ||--o{ JOB_DESCRIPTIONS : submits
    USERS ||--o{ GAP_ANALYSES : receives
    USERS ||--o{ ROADMAPS : follows
    SKILLS ||--o{ USER_SKILLS : classified_as
    GITHUB_CONNECTIONS ||--o{ REPOSITORIES : contains
    SKILLS ||--o{ ASSESSMENTS : tests
    ASSESSMENTS ||--o{ ASSESSMENT_QUESTIONS : contains
    ASSESSMENTS ||--o{ ASSESSMENT_ATTEMPTS : attempted_as
    JOB_DESCRIPTIONS ||--o{ GAP_ANALYSES : analysed_as
    GAP_ANALYSES ||--o| ROADMAPS : generates
    ROADMAPS ||--o{ ROADMAP_ITEMS : contains
    USERS ||--o{ OPPORTUNITIES : creates_admin
```

---

## 3. Tables

### 3.1 users (NEW — application-owned identity)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK default gen_random_uuid() | Internal application user id. |
| full_name | text NOT NULL | Display name. |
| email | text NOT NULL UNIQUE | Lowercase, validated; duplicate → 409. |
| password_hash | text NOT NULL | Argon2id hash only; never returned by APIs. |
| created_at | timestamptz NOT NULL default now() | |
| updated_at | timestamptz NOT NULL default now() | |

### 3.2 profiles

| Column | Type | Notes |
|---|---|---|
| id | uuid PK FK→users(id) ON DELETE CASCADE | One-to-one with user. |
| role | text NOT NULL check (student, job_seeker) | Profile role, not admin privilege. |
| institution | text | College or organization. |
| department | text | Department / branch. |
| education_level | text | Degree or course. |
| current_academic_year | text | e.g. "3rd semester". |
| graduation_year | integer | |
| bio | text | Short professional introduction. |
| location | text | City / region. |
| created_at / updated_at | timestamptz NOT NULL default now() | |

### 3.3 user_roles

| Column | Type | Notes |
|---|---|---|
| id | uuid PK default gen_random_uuid() | |
| user_id | uuid NOT NULL UNIQUE FK→users(id) ON DELETE CASCADE | |
| role | text NOT NULL check (user, admin) | Assigned only by trusted server-side operation. |
| created_at | timestamptz NOT NULL default now() | |

### 3.4 refresh_tokens (NEW)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK default gen_random_uuid() | |
| user_id | uuid NOT NULL FK→users(id) ON DELETE CASCADE | |
| token_hash | text NOT NULL | Stored hash of refresh token. |
| expires_at | timestamptz NOT NULL | |
| revoked_at | timestamptz | Set on logout/rotation. |
| created_at | timestamptz NOT NULL default now() | |

### 3.5 skills

`id uuid PK`, `name text NOT NULL`, `category text`, `created_at timestamptz`.

### 3.6 user_skills

`id uuid PK`, `user_id uuid FK→users(id)`, `skill_id uuid FK→skills(id)`, `evidence_type text check (repository_detected, assessment_verified)`, `source text`, `confidence integer check 0–100`, `created_at timestamptz`. Unique `(user_id, skill_id)`.

### 3.7 github_connections

`id uuid PK`, `user_id uuid UNIQUE FK→users(id)`, `github_username text NOT NULL`, `access_token_encrypted text NOT NULL`, `connected_at timestamptz`.

### 3.8 repositories

`id uuid PK`, `github_connection_id uuid FK→github_connections(id)`, `github_repo_id integer NOT NULL`, `full_name text NOT NULL`, `description text`, `language text`, `stargazers_count integer`, `forks_count integer`, `updated_at_github timestamptz`, `is_selected boolean default false`, `created_at timestamptz`.

### 3.9 assessments

`id uuid PK`, `title text NOT NULL`, `description text`, `type text check (mcq, coding)`, `skill_id uuid FK→skills(id)`, `passing_score integer check 0–100`, `created_by uuid FK→users(id)`, `is_active boolean default true`, `created_at timestamptz`.

### 3.10 assessment_questions

`id uuid PK`, `assessment_id uuid FK→assessments(id)`, `question_text text NOT NULL`, `question_type text check (mcq, coding)`, `options jsonb`, `correct_answer text`, `test_cases jsonb`, `points integer default 1`, `order_index integer NOT NULL`. Correct answers and test cases are never returned to clients.

### 3.11 assessment_attempts

`id uuid PK`, `user_id uuid FK→users(id)`, `assessment_id uuid FK→assessments(id)`, `score integer`, `max_score integer`, `passed boolean`, `answers jsonb`, `completed_at timestamptz default now()`.

### 3.12 job_descriptions

`id uuid PK`, `user_id uuid FK→users(id)`, `title text`, `company text`, `raw_text text NOT NULL`, `extracted_skills jsonb`, `created_at timestamptz`.

### 3.13 gap_analyses

`id uuid PK`, `user_id uuid FK→users(id)`, `job_description_id uuid FK→job_descriptions(id)`, `results jsonb NOT NULL`, `created_at timestamptz`.

Each result: `{ "skill": "...", "classification": "matched|partially_demonstrated|missing|unassessed", "explanation": "..." }`.

### 3.14 roadmaps

`id uuid PK`, `user_id uuid FK→users(id)`, `gap_analysis_id uuid FK→gap_analyses(id) ON DELETE SET NULL`, `title text NOT NULL`, `description text`, `created_at timestamptz`.

### 3.15 roadmap_items

`id uuid PK`, `roadmap_id uuid FK→roadmaps(id) ON DELETE CASCADE`, `milestone text NOT NULL`, `title text NOT NULL`, `description text`, `type text check (exercise, project)`, `order_index integer`, `is_completed boolean default false`, `completed_at timestamptz`.

### 3.16 opportunities

`id uuid PK`, `title text NOT NULL`, `company text NOT NULL`, `description text`, `skills_required jsonb`, `location text`, `application_url text`, `is_active boolean default true`, `created_by uuid FK→users(id)`, `created_at timestamptz`.

---

## 4. Indexes

`users(email)` unique index from constraint; `user_roles(user_id)`; `refresh_tokens(user_id)`; `user_skills(user_id)`, `user_skills(skill_id)`; `github_connections(user_id)`; `repositories(github_connection_id)`; `assessment_attempts(user_id)`, `assessment_attempts(assessment_id)`; `job_descriptions(user_id)`; `gap_analyses(user_id)`; `roadmaps(user_id)`; `roadmap_items(roadmap_id)`.

---

## 5. Authorization Model

- All ownership columns reference `users.id` (UUID). Every user-scoped query filters by the id from the verified token.
- Admin role is stored in `user_roles` and assigned only via trusted server-side operation (e.g. seeded manually), never through registration or profile updates.
- No provider RLS policies; no `auth.uid()`; no external auth schema.
- Parameterized SQLAlchemy queries only; no client-supplied identity used for authorization.

---

## 6. Migration Status

`[COMPLETED]` Alembic revisions: `0001_initial_schema` (application-owned schema, 16 tables), `0002_auth_sessions` (Phase 3 session tracking), and `0003_skills_management` (Phase 4). All are applied to the configured Neon branch. The historical `backend/migrations/001_init_schema.sql` remains untouched and Supabase-specific; it must never be applied to Neon.

## 10. Phase 4 skills schema

`[COMPLETED]` Revision `0003_skills_management` adds `skill_categories` (unique name), extends `skills` with `normalized_name` (unique), `category_id` (FK, SET NULL) and `description`, and extends `user_skills` with `proficiency_level`, `acquisition_source`, `years_of_experience`, `evidence_url`, `notes`, `updated_at`, plus CHECK constraints and indexes. Ownership stays on `user_skills.user_id -> users.id`; `(user_id, skill_id)` remains unique. Legacy `evidence_type`, `source` and `confidence` columns are retained but nullable for later evidence phases.

`[VERIFIED]` Catalogue seeding uses `backend/seed_skills.py` (idempotent `SELECT`-then-`INSERT`, no updates to existing rows). Current catalogue: 9 categories and 26 skills.

## 9. Phase 3 identity and ownership

`[COMPLETED]` `users` owns application identity with Argon2id `password_hash` (never plaintext). Registration creates `users`, `profiles` (default `student`) and `user_roles` (default `user`) in one transaction. `profiles.role` is the student/job-seeker application role; `user_roles.role` is the authorization role (`user`/`admin`). Both have CHECK constraints and are intentionally distinct. All ownership foreign keys reference `users.id` (UUID). Admin role is never settable by public registration or profile updates. Refresh sessions are stored as SHA-256 hashes with per-family rotation and reuse revocation.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)