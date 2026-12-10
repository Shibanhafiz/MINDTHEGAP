# Mind the Gap AI — Backend

FastAPI backend for Mind the Gap AI, a skill assessment and career
gap analysis platform for improving youth employability.

> **Status:** `[COMPLETED]` Phase 2 database foundation: the backend now uses
> SQLAlchemy 2.x + psycopg 3 against Neon PostgreSQL, with Alembic migrations.
> The first revision (`alembic/versions/0001_initial_schema.py`) has been applied
> to the verified production branch and the health endpoint executes a real
> `SELECT 1`. `[VERIFIED]` `migrations/001_init_schema.sql` is retained as a
> historical Supabase-era artifact and must not be applied to Neon.
> `[COMPLETED]` Phase 3 adds FastAPI-managed authentication (Argon2id, JWT
> HttpOnly cookies, rotating refresh tokens, CSRF, rate limits) and profile
> endpoints under `/api/v1/auth` and `/api/v1/profiles`. Alembic revision
> `0002_auth_sessions` is applied.
> `[COMPLETED]` Phase 4 adds Skills Management under `/api/v1/skills`
> (revision `0003_skills_management`).
> `[COMPLETED]` Phase 5 adds MCQ skill assessments under `/api/v1/assessments`
> and the in-progress service layer follows the target FastAPI module layout.
> `[COMPLETED]` Phase 6 adds public GitHub repository analysis under `/api/v1/github` (strict URL validation, deterministic evidence extraction, ownership/CSRF-protected endpoints).
> `[COMPLETED]` Phase 7 adds deterministic JD skill extraction + evidence-based gap analysis under `/api/v1/gap-analysis` (auth+CSRF+ownership; no AI/LLM claim; no skill/assessment auto-mutation).
> (revision `0004_skill_assessments`), including a seeded question bank,
> server-side scoring, result review and paginated history.

## Architecture (approved)

- FastAPI modular monolith with Pydantic validation.
- SQLAlchemy 2.x for database operations; Alembic for migrations.
- Neon PostgreSQL: `DATABASE_URL` (pooled) for application traffic,
  `DATABASE_URL_UNPOOLED` (direct) for migrations.
- Authentication owned by the backend: Argon2id password hashing, signed JWT
  access tokens in HttpOnly cookies, rotating refresh tokens, CSRF protection.
- Identity always derived from the verified token; ownership enforced server-side.
- Target schema is documented in `docs/DATABASE.md`.

## Current structure

- `app/main.py` — FastAPI app factory, CORS, centralized JSON error handlers.
- `app/core/config.py` — environment settings and secrets.
- `app/core/security.py` — Argon2id hashing, JWT creation/verification, CSRF helpers.
- `app/database/connection.py` — SQLAlchemy engine/session and real database health check.
- `app/models/` — SQLAlchemy models for users, profiles, sessions, skills, assessments.
- `app/schemas/` — Pydantic request/response models.
- `app/services/` — auth, profiles, skills, assessments and idempotent seeds.
- `app/api/routes/` — health, auth, profiles, skills, assessments.
- `alembic/versions/0001_initial_schema.py` … `0004_skill_assessments.py` — applied revisions.
- `seed_skills.py`, `seed_assessments.py` — idempotent catalogue/question seeds.
- `migrations/001_init_schema.sql` — historical Supabase SQL; **do not apply to Neon**.
- `tests/` — Pytest suite.

## Local setup

Python 3.11+ and pip. From this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
python -m pytest
```

Health check: `GET http://localhost:8000/api/v1/health`. API docs: `/docs`.

The backend reads `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (migrations)
from `backend/.env`. Never commit that file.

## Environment variables

| Variable | Scope | Purpose |
|---|---|---|
| `DATABASE_URL` | Secret | Pooled Neon connection string (`-pooler`, `sslmode=require`). |
| `DATABASE_URL_UNPOOLED` | Secret | Direct Neon connection for Alembic migrations. |
| `JWT_SECRET` | Secret | Signs access tokens. |
| `CSRF_SECRET` | Secret | Signs CSRF tokens. |
| `ACCESS_TOKEN_TTL_MINUTES` | Config | Short-lived access token lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | Config | Refresh token lifetime. |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` | Config | Cookie flags (production requires Secure). |
| `CSRF_COOKIE_NAME` | Config | CSRF double-submit cookie name. |
| `CORS_ORIGINS` | Config | Comma-separated allowed frontend origins; `*` rejected in production. |
| `ENVIRONMENT`, `API_V1_PREFIX`, `HOST`, `PORT` | Config | App settings. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Secret | Planned Phase 6 (backend only). |

Never place these in frontend `VITE_*` variables. `.env` files must not be committed.

## Migration workflow

`[VERIFIED]` Applied revisions on the configured Neon branch: `0001_initial_schema`,
`0002_auth_sessions`, `0003_skills_management`, `0004_skill_assessments`.
Use `python -m alembic upgrade head` (or `alembic upgrade head`) with
`DATABASE_URL_UNPOOLED` configured, then `python -m alembic current` to confirm.
Never edit an applied migration; add a new revision instead.

## Rate limiting and roles

`[VERIFIED]` Registration (5/min), login (10/min) and refresh (30/min) are limited
in-process per client IP. This is per worker only; a multi-worker deployment needs
a shared store before relying on the limits globally. No Redis/service is added.

`[VERIFIED]` `user_roles.role` (`user`/`admin`) is the authorization role returned
by `/auth/*`; `profiles.role` (`student`/`job_seeker`) is the application role
returned by `/profiles/me`. Registration sets `user` + `student`; clients cannot
set either value.

## Skills catalogue seed

`[COMPLETED]` Run `python seed_skills.py` from `backend/`. It inserts missing
categories and catalogue skills only; it never overwrites existing rows. Current
catalogue: 9 categories, 26 skills. Alembic revision `0003_skills_management`
must be applied first.

## Assessment seed

`[COMPLETED]` Run `python seed_assessments.py` from `backend/` after
`alembic upgrade head`. It inserts missing questions only, keyed by
`(skill_id, difficulty, question_text)`, and never overwrites existing questions
or attempts. Current bank: 72 questions (8 catalogue skills × 3 difficulties ×
3 questions), 288 options, exactly one correct option per question. Re-running
inserts nothing. Requires revision `0004_skill_assessments`.

## Tests

Run `python -m pytest -q`. Current suites cover auth, sessions, CSRF, cookies,
profiles, role consistency, skills management, MCQ assessments and the Phase 2
foundation. Never claim a test passed unless it was actually run.

**Prepared by:** Project Team  
**Date:** Phase 5 — Skill Assessments

Phase 8 admin/opportunities/report endpoints:
- `GET /api/v1/admin/stats`
- `GET/PATCH /api/v1/admin/users...`
- `GET/POST/PATCH /api/v1/admin/assessment-questions...`
- `GET/POST/PATCH/DELETE /api/v1/opportunities...` (public browse + admin manage)
- `POST /api/v1/reports`, `GET/PATCH /api/v1/reports/admin...`
