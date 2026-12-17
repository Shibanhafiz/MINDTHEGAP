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
    SKILLS ||--o{ ASSESSMENT_QUESTIONS : tests
    ASSESSMENT_QUESTIONS ||--o{ ASSESSMENT_OPTIONS : has
    ASSESSMENT_ATTEMPTS ||--o{ ASSESSMENT_ATTEMPT_QUESTIONS : serves
    ASSESSMENT_QUESTIONS ||--o{ ASSESSMENT_ATTEMPT_QUESTIONS : included_in
    ASSESSMENT_ATTEMPTS ||--o{ ASSESSMENT_ATTEMPT_ANSWERS : records
    ASSESSMENT_QUESTIONS ||--o{ ASSESSMENT_ATTEMPT_ANSWERS : answered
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

Phase 14: these existing nullable columns are now populated by assessment-gated verification (no schema change). Passing an assessment (`score_percentage >= 60.0`) sets `evidence_type='assessment_verified'`, `source='assessment:<difficulty>'`, `confidence=round(score_percentage)` on the user's row when the new evidence is stronger; declared fields (`proficiency_level`, `acquisition_source`, `years_of_experience`, `evidence_url`, `notes`) are preserved. Rows without a passed assessment keep null verification metadata (self-declared). GitHub analysis still never writes to `user_skills`.

### 3.7 github_connections

`id uuid PK`, `user_id uuid UNIQUE FK→users(id)`, `github_username text NOT NULL`, `access_token_encrypted text NOT NULL`, `connected_at timestamptz`.

### 3.8 repositories

`id uuid PK`, `github_connection_id uuid FK→github_connections(id)`, `github_repo_id integer NOT NULL`, `full_name text NOT NULL`, `description text`, `language text`, `stargazers_count integer`, `forks_count integer`, `updated_at_github timestamptz`, `is_selected boolean default false`, `created_at timestamptz`.

### 3.9 assessment_questions

`id uuid PK`, `skill_id uuid FK→skills(id) ON DELETE CASCADE`, `question_text text NOT NULL`, `difficulty text NOT NULL check (beginner, intermediate, advanced)`, `explanation text NOT NULL`, `is_active boolean NOT NULL default true`, `created_at / updated_at timestamptz NOT NULL default now()`. Unique `(skill_id, difficulty, question_text)`. Index `(skill_id, difficulty, is_active)`.

### 3.10 assessment_options

`id uuid PK`, `question_id uuid FK→assessment_questions(id) ON DELETE CASCADE`, `option_text text NOT NULL`, `display_order integer NOT NULL check (>= 1)`, `is_correct boolean NOT NULL default false`. Unique `(question_id, display_order)`. A partial unique index on `(question_id) WHERE is_correct` enforces at most one correct option per question; the seeder guarantees exactly one.

### 3.11 assessment_attempts

`id uuid PK`, `user_id uuid FK→users(id) ON DELETE CASCADE`, `skill_id uuid FK→skills(id) ON DELETE CASCADE`, `difficulty text NOT NULL check (beginner, intermediate, advanced)`, `total_questions integer NOT NULL check (> 0)`, `correct_answers integer NOT NULL default 0 check (0…total_questions)`, `score_percentage double precision NULL check (0–100)`, `status text NOT NULL check (in_progress, submitted)`, `started_at timestamptz NOT NULL default now()`, `submitted_at timestamptz`, `time_taken_seconds integer NULL check (>= 0)`. A CHECK constraint ties `submitted_at` to `status`. Partial unique index `(user_id, skill_id, difficulty) WHERE status = 'in_progress'` allows at most one active attempt per user/skill/difficulty. Index `(user_id, started_at)`.

### 3.12 assessment_attempt_questions

`id uuid PK`, `attempt_id uuid FK→assessment_attempts(id) ON DELETE CASCADE`, `question_id uuid FK→assessment_questions(id) ON DELETE RESTRICT`, `display_order integer NOT NULL check (>= 1)`. Unique `(attempt_id, question_id)` and `(attempt_id, display_order)`. Persists the exact served question set, including questions the user leaves unanswered.

### 3.13 assessment_attempt_answers

`id uuid PK`, `attempt_id uuid FK→assessment_attempts(id) ON DELETE CASCADE`, `question_id uuid FK→assessment_questions(id) ON DELETE RESTRICT`, `selected_option_id uuid FK→assessment_options(id) ON DELETE RESTRICT`, `is_correct boolean NOT NULL default false`, `answered_at timestamptz NOT NULL default now()`. Unique `(attempt_id, question_id)`.

### 3.14 job_descriptions (`[COMPLETED]` - Phase 7 schema present; table created by migration `0001_initial_schema`)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK default gen_random_uuid() | |
| user_id | uuid NOT NULL FK -> users(id) ON DELETE CASCADE | Owner; indexed (`job_descriptions_user_id_idx`). |
| title | text NULL | Optional JD title (trimmed in app layer). |
| company | text NULL | Optional company name (trimmed in app layer). |
| raw_text | text NOT NULL | Submitted JD text (stored as plain text; treated as untrusted input). |
| extracted_skills | jsonb NULL | Extraction snapshot (`required`, `preferred`, `unmatched_terms`). |
| created_at | timestamptz NOT NULL default now() | |

### 3.15 gap_analyses (`[COMPLETED]` - Phase 7 schema present; table created by migration `0001_initial_schema`, index added by `0006_gap_analysis_indexes`)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK default gen_random_uuid() | |
| user_id | uuid NOT NULL FK -> users(id) ON DELETE CASCADE | Owner; indexed (`gap_analyses_user_id_idx`). |
| job_description_id | uuid NOT NULL FK -> job_descriptions(id) ON DELETE CASCADE | Indexed (`gap_analyses_job_description_id_idx`, added in `0006_gap_analysis_indexes`). |
| results | jsonb NOT NULL | Analysis snapshot: summary counts, extracted required/preferred skills, unmatched terms, per-skill results, recommendations. |
| created_at | timestamptz NOT NULL default now() | |

Phase 7 `results` shape (implemented):
- `summary`: `{required_skill_count, preferred_skill_count, matched_skill_count, partial_skill_count, missing_skill_count}`
- `required_skills[]` / `preferred_skills[]`: extracted catalogue skill evidence (`skill_id`, `skill_name`, `category_name`, `requirement_type`, `matched_text`, `evidence_snippet`)
- `unmatched_terms[]`: heuristic technical terms not matched to catalogue (manual review only)
- `skill_results[]`: `{skill_id, skill_name, category_name, requirement_type, status=matched|partial|missing, explanation, matched_text, evidence[], recommended_action}`
- `recommendations[]`: `{priority, skill_name, requirement_type, reason, action}`

Evidence kinds stored/rendered: `declared_skill` (self-declared), `assessment` (submitted attempt evidence), `github_repository` (repo technology detection evidence). No proficiency is auto-updated by Phase 7.

### 3.16 roadmaps (`[EXTENDED]` - Phase 14; base table created in `0001_initial_schema`)

`id uuid PK`, `user_id uuid NOT NULL FK→users(id) ON DELETE CASCADE`, `gap_analysis_id uuid NULL FK→gap_analyses(id) ON DELETE SET NULL`, `title text NOT NULL`, `description text`, `job_title text NULL`, `company text NULL`, `created_at timestamptz NOT NULL`, `updated_at timestamptz NOT NULL`.

Phase 14 migration `0009_phase14_roadmaps`: unique constraint `roadmaps_user_gap_key` on `(user_id, gap_analysis_id)` so each gap analysis maps to at most one roadmap per user; adds `job_title`, `company`, `updated_at`. Existing rows are preserved.

### 3.17 roadmap_items (`[EXTENDED]` - Phase 14; base table created in `0001_initial_schema`)

`id uuid PK`, `roadmap_id uuid NOT NULL FK→roadmaps(id) ON DELETE CASCADE`, `milestone text NOT NULL`, `title text NOT NULL`, `description text`, `type text NOT NULL check (learning, practice, project, verification, exercise)`, `order_index integer NOT NULL`, `is_completed boolean NOT NULL default false`, `completed_at timestamptz NULL`, `skill_id uuid NULL FK→skills(id) ON DELETE SET NULL`, `skill_name text NULL`, `requirement_type text NULL check (required, preferred)`, `priority text NOT NULL default 'medium' check (high, medium, low)`, `why_it_matters text NULL`, `recommended_action text NULL`.

Phase 14 migration `0009_phase14_roadmaps`: widens `roadmap_items_type_check` to include `learning`, `verification`, `practice` alongside the legacy `exercise`, `project`; adds `skill_id`, `skill_name`, `requirement_type`, `priority`, `why_it_matters`, `recommended_action`; adds `roadmap_items_priority_check`, `roadmap_items_requirement_type_check` and unique constraint `roadmap_items_roadmap_order_key` on `(roadmap_id, order_index)`. Existing rows are preserved.

### 3.18 opportunities (`[EXTENDED]` - Phases 8 and 14; base table created in `0001_initial_schema`)

Existing columns: `id, title, company, description, skills_required(jsonb), location, application_url, is_active, created_by, created_at`.
Phase 8 migration `0007_phase8_admin_opp_reports` adds: `opportunity_type` (internship/job/entry_level), `experience_level` (entry/junior/mid/senior/any, nullable), `preferred_skills` (jsonb), `application_deadline` (timestamptz), `is_published` (boolean default false), `updated_at` (timestamptz). Indexes on published/deadline/type.
Phase 14 migration `0008_phase14_opportunities` widens `opportunities_type_check` to `internship, job, entry_level, student_program, hackathon, competition, training`, and adds nullable `work_mode` (check `remote, hybrid, onsite`) and nullable `eligibility` (free text). No opportunities are seeded by any migration; existing rows are preserved.

### 3.17 reports (`[COMPLETED - Phase 8]`)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| reporter_user_id | uuid FK -> users(id) CASCADE | reporter (server-set) |
| target_type | text | opportunity/user/assessment_question/platform |
| target_id | uuid NULL | target record id |
| reason | text | short reason |
| description | text | details (validated length) |
| status | text | open/under_review/resolved/dismissed |
| resolution_note | text NULL | admin note |
| resolved_by | uuid NULL FK -> users(id) SET NULL | |
| resolved_at / created_at / updated_at | timestamptz | |

### 3.18 users (Phase 8 addition)
`users.is_active` boolean default true added by `0007_phase8_admin_opp_reports` (used for admin disable/reactivate; login/refresh/current-user enforce).

## 4. Indexes

`users(email)` unique index from constraint; `user_roles(user_id)`; `refresh_tokens(user_id)`; `user_skills(user_id)`, `user_skills(skill_id)`; `github_connections(user_id)`; `repositories(github_connection_id)`; `assessment_questions(skill_id, difficulty, is_active)`; `assessment_options(question_id)` plus a partial unique index enforcing one correct option per question; `assessment_attempts(user_id, started_at)` plus a partial unique index enforcing one in-progress attempt per `(user_id, skill_id, difficulty)`; unique constraints on attempt question/answer membership; `job_descriptions(user_id)`; `gap_analyses(user_id)`; `roadmaps(user_id)`; unique `roadmaps(user_id, gap_analysis_id)`; `roadmap_items(roadmap_id)`; unique `roadmap_items(roadmap_id, order_index)`.

---

## 5. Authorization Model

- All ownership columns reference `users.id` (UUID). Every user-scoped query filters by the id from the verified token.
- Admin role is stored in `user_roles` and assigned only via trusted server-side operation (e.g. seeded manually), never through registration or profile updates.
- No provider RLS policies; no `auth.uid()`; no external auth schema.
- Parameterized SQLAlchemy queries only; no client-supplied identity used for authorization.

---

## 6. Migration Status

`[COMPLETED]` Alembic revisions: `0001_initial_schema` (application-owned schema), `0002_auth_sessions` (Phase 3 session tracking), `0003_skills_management` (Phase 4), and `0004_skill_assessments` (Phase 5). All are applied to the configured Neon branch.

`0004_skill_assessments` replaced the unused legacy `assessments`, `assessment_questions` and `assessment_attempts` scaffolding from `0001` (verified to contain zero rows before upgrade) with the normalized Phase 5 tables. Its downgrade drops the Phase 5 tables and recreates the empty legacy scaffolding so the schema matches `0003`; any Phase 5 attempts and answers are knowingly discarded by a downgrade and are not restored. The historical `backend/migrations/001_init_schema.sql` remains untouched and Supabase-specific; it must never be applied to Neon.

## 6.4 GitHub repository analysis (Phase 6) (`[COMPLETED - limited]`)

Public GitHub repository analysis only (no OAuth/private repos). Implemented by Alembic migration `0005_github_repositories` (down revision `0004_skill_assessments`).

- **`github_repositories`**: one analyzed public repository per user. Columns: `id` UUID PK, `user_id` FK `users.id` CASCADE, `github_owner`, `repository_name`, `repository_url`, `github_repository_id` int, `default_branch`, `description`, `primary_language`, `stars_count`, `forks_count`, `open_issues_count`, `repository_size`, `visibility` (default `public`), `created_at`, `updated_at`. Unique `(user_id, github_repository_id)`, unique `(user_id, repository_url)`, index on `user_id`.
- **`repository_analyses`**: append-only history. Columns: `id` UUID PK, `repository_id` FK `github_repositories.id` CASCADE, `status` (`completed`/`failed`), `analysis_version` int default 1, `analyzed_at`, `completed_at`, `error_code`, `summary`, `readme_summary`. Checks: status enum; failed requires `error_code`.
- **`repository_languages`**: `id`, `analysis_id` FK CASCADE, `language_name`, `bytes_count >= 0`, `percentage` 0-100; unique `(analysis_id, language_name)`.
- **`repository_technologies`**: `id`, `analysis_id` FK CASCADE, nullable `skill_id` FK `skills.id` SET NULL, `technology_name`, `detection_source`, `evidence_description`, `confidence_level` (`strong|moderate|limited`); unique `(analysis_id, technology_name)`.
- **`repository_files`**: `id`, `analysis_id` FK CASCADE, `file_path`, `file_type`, `evidence_category`.

Notes: evidence only; no `user_skills`/proficiency mutation. README summary stored as untrusted display text, not technical evidence. Re-analyzing same user+GitHub repo reuses repository row and inserts a new analysis row.

## 7. Phase 3 identity and ownership

`[COMPLETED]` `users` owns application identity with Argon2id `password_hash` (never plaintext). Registration creates `users`, `profiles` (default `student`) and `user_roles` (default `user`) in one transaction. `profiles.role` is the student/job-seeker application role; `user_roles.role` is the authorization role (`user`/`admin`). Both have CHECK constraints and are intentionally distinct. All ownership foreign keys reference `users.id` (UUID). Admin role is never settable by public registration or profile updates. Refresh sessions are stored as SHA-256 hashes with per-family rotation and reuse revocation.

## 8. Phase 4 skills schema

`[COMPLETED]` Revision `0003_skills_management` adds `skill_categories` (unique name), extends `skills` with `normalized_name` (unique), `category_id` (FK, SET NULL) and `description`, and extends `user_skills` with `proficiency_level`, `acquisition_source`, `years_of_experience`, `evidence_url`, `notes`, `updated_at`, plus CHECK constraints and indexes. Ownership stays on `user_skills.user_id -> users.id`; `(user_id, skill_id)` remains unique. Legacy `evidence_type`, `source` and `confidence` columns are retained but nullable for later evidence phases.

`[VERIFIED]` Catalogue seeding uses `backend/seed_skills.py` (idempotent `SELECT`-then-`INSERT`, no updates to existing rows). Current catalogue: 9 categories and 26 skills.

## 9. Phase 5 assessment schema

`[COMPLETED]` Revision `0004_skill_assessments` replaces the empty legacy assessment scaffolding with:

- `assessment_questions` and `assessment_options`, keyed to `skills.id`, with difficulty, explanation, active flag, four options per question and a partial unique index allowing at most one correct option.
- `assessment_attempts`, owned by `users.id`, recording skill, difficulty, fixed question count, correct count, score percentage, status and timestamps. A partial unique index prevents more than one in-progress attempt per user/skill/difficulty.
- `assessment_attempt_questions`, which stores the exact served question set in display order so unanswered questions remain part of a submitted attempt.
- `assessment_attempt_answers`, which stores the selected option and the server-computed correctness for each answered question. A submitted attempt's answers are not modified by the API.

`[VERIFIED]` `backend/seed_assessments.py` idempotently seeds 72 questions (8 catalogue skills × 3 difficulties × 3 questions) with 288 options and exactly 72 correct options. Re-running it inserts nothing and never changes existing questions or attempts. Current Neon counts after three runs: 72 questions, 288 options, 72 correct, 0 attempts.

## 10. Phase 14 schema — assessment-gated verification, opportunities, roadmaps

`[COMPLETED]` Migrations are additive only (no data reset/drop):

- `0008_phase14_opportunities` (down `0007_phase8_admin_opp_reports`): widens the opportunity type check to seven types; adds nullable `work_mode` (check constraint) and nullable `eligibility`; drops/recreates the type check constraint safely. Existing rows keep their values.
- `0009_phase14_roadmaps` (down `0008_phase14_opportunities`): extends legacy `roadmaps`/`roadmap_items` in place — adds `job_title`, `company`, `updated_at` to `roadmaps` with unique `(user_id, gap_analysis_id)`; adds skill/priority/requirement/why/action columns to `roadmap_items`, widens the type check, adds priority/requirement checks and unique `(roadmap_id, order_index)`. Existing rows are preserved (nulls/defaults applied where needed).
- Assessment pass state is derived deterministically from `assessment_attempts.score_percentage >= 60.0`; no pass column or assessment migration is added. Assessment verification metadata reuses the existing nullable `user_skills.evidence_type`, `source`, `confidence` columns.

`[VERIFIED]` On the configured Neon dev branch, `alembic upgrade head` moved `0007_phase8_admin_opp_reports` → `0008_phase14_opportunities` → `0009_phase14_roadmaps` with row counts preserved before and after: 3 users, 26 skills, 72 assessment_questions, 2 gap_analyses, 6 assessment_attempts, 4 user_skills (all null verification metadata), 2 job_descriptions, 0 opportunities, 0 roadmaps, 0 roadmap_items. No seed or backfill of opportunities/roadmaps was run.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)