# Implementation Plan

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md, docs/SRS.md, docs/ARCHITECTURE.md, docs/DATABASE.md, docs/API.md

---

## 1. Development Phases

Work proceeds one phase at a time. Each phase must be verified (tests pass, build succeeds) before the next begins. Do not start later phases automatically.

| Phase | Focus | Status |
|---|---|---|
| 0 | Planning and documentation | `[COMPLETED]` (this revision) |
| 1 | Frontend foundation adaptation | `[COMPLETED]` (this revision) |
| 2 | Backend and Neon database foundation | `[COMPLETED]` | Neon provisioned; SQLAlchemy 2.x + psycopg 3; Alembic 0001 applied; health endpoint verified with real `SELECT 1` |
| 3 | Authentication and student profiles | `[COMPLETED]` | FastAPI auth endpoints, Argon2id, JWT cookies, refresh rotation/CSRF, profile CRUD, frontend integration |
| 3.5 | Browser verification and consistency audit | `[COMPLETED]` | Browser-level auth flow verified; role distinction documented and regression-tested; lint warnings resolved |
| 4 | Skills Management | `[COMPLETED]` | 0003 migration, seed catalogue, skills CRUD/filters/summary API, Skills page |
| 4 | GitHub integration | Pending |
| 5 | Repository analysis and skill evidence | Pending |
| 6 | Practical skill assessments | Pending |
| 7 | Job description NLP analysis | Pending |
| 8 | Career gap analysis | Pending |
| 9 | Personalized learning roadmaps | Pending |
| 10 | Dashboard and progress tracking | Pending |
| 11 | Admin and opportunities | Pending |
| 12 | Testing, deployment and documentation | Pending |

`[VERIFIED]` Earlier Supabase-based backend and frontend foundations exist. The frontend is being adapted in Phase 1; the backend will be replaced in Phase 2.

---

## 2. Phase details

### Phase 0 — Planning and documentation
- **Functionality:** Approve simplified architecture; revise PRD, SRS, ARCHITECTURE, DATABASE, API, IMPLEMENTATION_PLAN, READMEs.
- **Files:** `docs/*.md`, root `README.md`, `backend/README.md`.
- **Database/API/Frontend:** none.
- **Tests:** none.
- **Depends on:** nothing.
- **Done when:** all documents consistently describe FastAPI auth, Neon, SQLAlchemy/Alembic, and no Supabase/Clerk.

### Phase 1 — Frontend foundation adaptation
- **Functionality:** remove Supabase SDK; centralized API client; API-ready auth context; validation on login/register; protected routes with loading/error states.
- **Files:** `frontend/src/lib/api.ts`, `frontend/src/hooks/useAuth.ts`, `App.tsx`, `pages/{Login,Register,Profile,Layout components}`, `tests/*`, `package.json`, `.env.example`.
- **Database/API:** none (endpoints are not implemented).
- **Frontend pages:** landing, dashboard shell, login, register, protected layout.
- **Tests:** Vitest (api client, auth states, validation, protected routes, smoke).
- **Depends on:** Phase 0.
- **Done when:** build + tests pass, no Supabase references in frontend source.

### Phase 2 — Backend and Neon database foundation
- **Functionality:** FastAPI config, SQLAlchemy engine/session, Alembic setup, honest health check, CORS/errors.
- **Files:** `backend/app/core/config.py`, `app/db/*`, `app/main.py`, `alembic/*`, `requirements.txt`, `.env.example`.
- **Database:** application-owned schema from docs/DATABASE.md.
- **API:** `GET /api/v1/health`.
- **Tests:** Pytest startup/config/DB/health.
- **Depends on:** Phase 0.
- **Done when:** backend starts against Neon dev branch; health reports real DB state.

### Phase 3 — Authentication and student profiles
- **Functionality:** register/login/logout/refresh/me, Argon2id, JWT cookies, CSRF, profile CRUD.
- **Files:** `api/routes/auth.py`, `profiles.py`, `services/auth.py`, `core/security.py`, `models/*`, `schemas/*`; frontend Login/Register/Profile.
- **Database:** users, profiles, user_roles, refresh_tokens.
- **API:** `/api/v1/auth/*`, `/api/v1/profiles/me`.
- **Tests:** auth validation, JWT/cookies/CSRF, ownership.
- **Depends on:** Phase 2.
- **Done when:** full registration → login → profile loop works end to end.

### Phase 4 — GitHub integration
- **Functionality:** configure GitHub OAuth, encrypted token storage, fetch public repositories.
- **Files:** `api/routes/github.py`, `services/github.py`, GitHub page.
- **Database:** github_connections.
- **API:** `/api/v1/github/auth-url`, `/callback`, `/repositories`.
- **Tests:** mocked GitHub client.
- **Depends on:** Phase 3.
- **Done when:** user can connect and list repositories.

### Phase 5 — Repository analysis and skill evidence
- **Functionality:** language/technology detection, repository selection, evidence records.
- **Files:** `services/repo_analysis.py`, Skills/evidence UI.
- **Database:** repositories, user_skills.
- **API:** `/api/v1/github/repositories/{id}/select`, `/api/v1/users/me/skills`.
- **Tests:** detection rules.
- **Depends on:** Phases 3–4.
- **Done when:** detected skills shown with source; no proficiency claim.

### Phase 6 — Practical skill assessments
- **Functionality:** MCQs, coding challenges where feasible, test-case evaluation, results.
- **Files:** `api/routes/assessments.py`, `services/assessment.py`, Assessments UI.
- **Database:** assessments, assessment_questions, assessment_attempts.
- **API:** `/api/v1/assessments`, `/api/v1/assessments/{id}/attempt`.
- **Tests:** evaluator and result storage.
- **Depends on:** Phases 2–3.
- **Done when:** passing result verifies a skill.

### Phase 7 — Job description NLP analysis
- **Functionality:** paste JD; spaCy + rule-based skill extraction.
- **Files:** `api/routes/job_descriptions.py`, `services/nlp.py`, Career UI.
- **Database:** job_descriptions.
- **API:** `/api/v1/job-descriptions`.
- **Tests:** extraction cases; no invented requirements.
- **Depends on:** Phase 3.
- **Done when:** only skills present in text are extracted.

### Phase 8 — Career gap analysis
- **Functionality:** classify matched / partially demonstrated / missing / unassessed with explanations.
- **Files:** `api/routes/gap_analysis.py`, results UI.
- **Database:** gap_analyses.
- **API:** `/api/v1/gap-analysis`.
- **Tests:** classification logic.
- **Depends on:** Phases 5, 7.
- **Done when:** transparent gap report displayed.

### Phase 9 — Personalized learning roadmaps
- **Functionality:** priorities, milestones, exercises, projects, completion tracking.
- **Files:** `api/routes/roadmaps.py`, `services/roadmap.py`, Roadmap UI.
- **Database:** roadmaps, roadmap_items.
- **API:** `/api/v1/roadmaps`, `/api/v1/roadmap-items/{id}`.
- **Tests:** generation and completion.
- **Depends on:** Phase 8.
- **Done when:** roadmap reflects real gaps.

### Phase 10 — Dashboard and progress tracking
- **Functionality:** real stats, recent activity, charts from real data (Recharts).
- **Files:** Dashboard page, `recharts` dependency.
- **Database:** read-only aggregates if needed.
- **API:** optional aggregate endpoints.
- **Tests:** rendering with real/mocked API data.
- **Depends on:** Phases 3–9.
- **Done when:** no fabricated numbers or fake charts.

### Phase 11 — Admin and opportunities
- **Functionality:** admin role, manage assessments/opportunities, opportunity listing.
- **Files:** `api/routes/admin.py`, `opportunities.py`, admin UI.
- **Database:** user_roles, opportunities.
- **API:** `/api/v1/admin/*`, `/api/v1/opportunities`.
- **Tests:** admin authorization.
- **Depends on:** Phase 3.
- **Done when:** non-admin access denied; admins can manage.

### Phase 12 — Testing, deployment and documentation
- **Functionality:** integration tests, security review, responsive checks, deployment, final docs.
- **Files:** tests, README, docs.
- **Database:** production migration.
- **API:** final contract verification.
- **Tests:** full frontend + backend suites.
- **Depends on:** all previous phases.
- **Done when:** application runs with clear instructions and no critical bugs.

---

## 3. Definition of Done (per phase)

- Planned tasks implemented; no unrelated changes.
- Tests written and actually executed.
- Build succeeds (frontend `npm run build`, backend starts).
- No hardcoded secrets or fake data.
- Documentation updated when interfaces change.
- Exit criteria met; wait for explicit approval before the next phase.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)