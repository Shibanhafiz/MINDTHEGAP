# Mind the Gap AI — Backend

FastAPI backend for Mind the Gap AI, an AI-powered skill assessment and career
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

## Target architecture (approved)

- FastAPI modular monolith with Pydantic validation.
- SQLAlchemy 2.x for database operations; Alembic for migrations.
- Neon PostgreSQL: `DATABASE_URL` (pooled) for application traffic,
  `DATABASE_URL_UNPOOLED` (direct) for migrations.
- Authentication owned by the backend: Argon2id password hashing, signed JWT
  access tokens in HttpOnly cookies, rotating refresh tokens, CSRF protection.
- Identity always derived from the verified token; ownership enforced server-side.
- Target schema is documented in `docs/DATABASE.md`.

## Current files (legacy foundation)

- `app/main.py` — FastAPI app factory, CORS, centralized JSON error handlers.
- `app/core/config.py` — environment settings (currently `SUPABASE_*` fields).
- `app/core/security.py` — Supabase HS256 JWT verifier (to be replaced).
- `app/database/connection.py` — supabase-py client and health check (to be replaced).
- `app/services/auth.py` — bearer-token dependency (to be replaced).
- `app/api/routes/health.py` — `GET /api/v1/health` (only implemented endpoint).
- `migrations/001_init_schema.sql` — historical Supabase SQL; **do not apply to Neon**.
- `tests/` — Pytest suite for the current foundation.

## Current setup (legacy, for reference only)

Python 3.11+ and pip. From this directory:

```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Windows PowerShell
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
python -m pytest
```

Health check: `GET http://localhost:8000/api/v1/health`. API docs: `/docs`.

No live Supabase project is configured for this repository (no backend `.env`,
no credentials). The health endpoint reports `not_configured` honestly when
database credentials are absent.

## Target environment variables (Phase 2+)

| Variable | Scope | Purpose |
|---|---|---|
| `DATABASE_URL` | Secret | Pooled Neon connection string (`-pooler`, `sslmode=require`). |
| `DATABASE_URL_UNPOOLED` | Secret | Direct Neon connection for Alembic migrations. |
| `JWT_SECRET` | Secret | Signs access tokens. |
| `ACCESS_TOKEN_TTL_MINUTES` | Config | Short-lived access token lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | Config | Refresh token lifetime. |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` | Config | Cookie flags (production requires Secure). |
| `CSRF_COOKIE_NAME` | Config | CSRF double-submit cookie name. |
| `CORS_ORIGINS` | Config | Comma-separated allowed frontend origins; `*` rejected in production. |
| `ENVIRONMENT`, `API_V1_PREFIX`, `HOST`, `PORT` | Config | App settings. |
| `JWT_SECRET`, `CSRF_SECRET` | Secret | Set locally in `backend/.env`; generated during Phase 3. |
| `ACCESS_TOKEN_TTL_MINUTES`, `REFRESH_TOKEN_TTL_DAYS` | Config | Session lifetimes (defaults 15 minutes / 7 days). |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | Config | Cookie flags; production requires `COOKIE_SECURE=true`. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Secret | Phase 4 (backend only). |

Never place these in frontend `VITE_*` variables. `.env` files must not be committed.

## Migration workflow (Phase 2+)

1. Create a Neon project and a development branch.
2. Configure Alembic with `DATABASE_URL_UNPOOLED`.
3. Generate the first revision from `docs/DATABASE.md` (application-owned
   `users`, `profiles`, `user_roles`, `refresh_tokens`, and retained domain tables).
4. Run `alembic upgrade head` on the development branch, verify, then production.
5. Keep the old Supabase project untouched until the replacement is verified.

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

## Tests

Run `python -m pytest -q`. Current suites cover auth, sessions, CSRF, cookies,
profiles, role consistency, skills management and the Phase 2 foundation. Never
claim a test passed unless it was actually run.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)