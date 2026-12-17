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
| 5 | Practical skill assessments (MCQ) | `[COMPLETED]` | 0004 migration, idempotent 72-question seed, server-scored attempts/results/history, Assessments UI, Skills latest-result display |
| 6 | GitHub integration and repository analysis | `[COMPLETED]` | Public-repository analysis only (no GitHub OAuth); migration `0005_github_repositories`; evidence only, never writes `user_skills` |
| 7 | Job description NLP analysis | `[COMPLETED]` | Deterministic catalogue/alias extraction; migration `0006_gap_analysis_indexes`; saved analyses under `/api/v1/gap-analysis` |
| 8 | Career gap analysis | `[COMPLETED]` | Gap statuses + ordered recommendations; matched/partial/missing rules documented in API.md section 8 |
| 9 | Personalized learning roadmaps | `[COMPLETED]` | Implemented in Phase 14: deterministic roadmaps from gap analyses, migration `0009_phase14_roadmaps` |
| 10 | Dashboard and progress tracking | Pending |
| 11 | Admin and opportunities | `[COMPLETED]` | Admin dashboard, opportunities CRUD, reports; migration `0007_phase8_admin_opp_reports` (opportunities extended in Phase 14, migration `0008`) |
| 12 | Testing, deployment and documentation | Pending |
| 14 | Assessment-gated verification, useful opportunities, personalized learning roadmap | `[COMPLETED]` | Pass threshold 60 + verification upsert, evidence-aware opportunity relevance + filters, deterministic roadmap generation/refresh/progress, migrations `0008`/`0009`, full tests/docs |

`[VERIFIED]` Phases 0–8, 11 and 14 are implemented and verified. Phase 5 was completed with MCQ assessments only; automatic `assessment_verified` marking of passed skills was added in Phase 14. Coding challenges and deployment (Phase 9/12) remain future work.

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

### Phase 4 — Skills Management (`[COMPLETED]`)
- **Functionality:** catalogue browsing, user-owned skills with proficiency, acquisition source, optional experience/evidence/notes, server-side search/filter/summary.
- **Files:** `app/models/{skill,skill_category,user_skill}.py`, `services/skills.py`, `api/routes/skills.py`, `seed_skills.py`; frontend `pages/Skills.tsx`, `components/skills/*`, `types/skills.ts`.
- **Database:** `skill_categories`, extended `skills`, extended `user_skills` (revision `0003_skills_management`).
- **API:** `/api/v1/skills`, `/catalogue`, `/summary`, `/{user_skill_id}`.
- **Tests:** skills API/auth/ownership/duplicate/filter tests; frontend Skills tests.
- **Depends on:** Phases 2–3.
- **Done when:** a user can add, edit, filter and delete skills from the catalogue against real data.

### Phase 5 — Practical skill assessments (`[COMPLETED]`)
- **Functionality:** MCQ assessments with a curated question bank, catalogue/instructions, authenticated attempt flow, autosaved answers, server-side scoring, result review with explanations, paginated history, and latest-result display on Skills. Fixed 3 questions per attempt across beginner/intermediate/advanced.
- **Deferred:** coding challenges and test-case evaluation. (Automatic `assessment_verified` marking of `user_skills` after a pass was implemented in Phase 14; failed attempts never change the profile, declared fields are preserved, and GitHub detection never verifies skills.)
- **Files:** `app/models/{assessment_question,assessment_attempt}.py`, `services/assessments.py`, `services/assessment_seed.py`, `api/routes/assessments.py`, `seed_assessments.py`, `tests/test_assessments_api.py`; frontend assessment pages/components/types/tests.
- **Database:** normalized `assessment_questions`, `assessment_options`, `assessment_attempts`, `assessment_attempt_questions`, `assessment_attempt_answers` (revision `0004_skill_assessments`, replacing empty legacy scaffolding).
- **API:** `/api/v1/assessments/catalogue`, `/{skill_id}`, `/{skill_id}/start`, `/attempts`, `/attempts/{id}`, `/attempts/{id}/answers`, `/attempts/{id}/submit`, `/attempts/{id}/result`.
- **Tests:** catalogue/availability, auth/CSRF, ownership, no pre-submit answer leakage, server-side scoring, immutability, pagination, seed idempotency; frontend catalogue/instructions/attempt/result/history and Skills integration tests.
- **Depends on:** Phases 2–4.
- **Done when:** a user can browse assessments, complete and submit an attempt, review the result and see it in history with persisted Neon data.

### Phase 6 — GitHub integration and repository analysis
- **Functionality:** configure GitHub OAuth, encrypted token storage, fetch public repositories, select repositories, detect languages/technologies and record evidence.
- **Files:** `api/routes/github.py`, `services/github.py`, `services/repo_analysis.py`, GitHub page, Skills evidence UI.
- **Database:** `github_connections`, `repositories`, `user_skills`.
- **API:** `/api/v1/github/auth-url`, `/callback`, `/repositories`, `/repositories/{id}/select`.
- **Tests:** mocked GitHub client and detection rules.
- **Depends on:** Phase 3.
- **Done when:** a user can connect GitHub, select repositories and see detected skills as evidence without a proficiency claim.

### Phase 7 - Job description analysis and skill gap detection (`[COMPLETED]`)
- **Functionality:** authenticated JD submission (title/company/text); deterministic catalogue/alias extraction; required/preferred heuristic; unmatched technical terms; gap comparison against declared skills, submitted assessment evidence, and GitHub repository technology evidence; matched/partial/missing results; prioritized recommendations; saved history/detail/delete.
- **Files:** `api/routes/gap_analysis.py`, `services/skill_extraction.py`, `services/gap_analysis.py`, `schemas/gap_analysis.py`, `models/job_description.py`, `models/gap_analysis.py`, frontend `pages/Career.tsx`, `pages/CareerAnalysisDetail.tsx`, `types/gapAnalysis.ts`.
- **Database:** `job_descriptions` and `gap_analyses` were created by `0001_initial_schema`; Phase 7 migration `0006_gap_analysis_indexes` adds `gap_analyses_job_description_id_idx`.
- **API:** `POST/GET/GET/{id}/DELETE /api/v1/gap-analysis` (analyze + history/detail/delete).
- **Tests:** backend service/API tests (extraction aliases/duplicates/required-vs-preferred, gap statuses/evidence, auth/CSRF/ownership/CRUD/validation); frontend Career tests (submit/loading/error/result/history rendering).
- **Depends on:** Phases 3-6.
- **Done when:** only catalogue skills present in text are extracted; results use real stored evidence; no auto-mutation of skills/assessments; ownership/CSRF enforced. `[COMPLETED]`

### Phase 8 - Admin dashboard, opportunities, and reports (`[COMPLETED]`)
- **Functionality:** admin-only dashboard/stats (live DB counts), user list + disable/reactivate (safe), assessment question-bank create/update/activate-deactivate, opportunities CRUD/publish/archive/delete with search/filter/detail, user reports + admin resolution workflow.
- **Files:** backend `api/routes/admin.py`, `api/routes/opportunities.py`, `api/routes/reports.py`, services `admin.py`, `opportunities.py`, `reports.py`, schemas/models for opportunity/report/admin, migration `0007_phase8_admin_opp_reports.py`; frontend admin pages, opportunities pages, route guard/nav updates.
- **Database:** `users.is_active` added; `opportunities` extended; `reports` table added (migration `0007_phase8_admin_opp_reports`).
- **Security:** server-side admin role enforcement, CSRF on mutations, ownership/IDOR protections, URL/text validation, no password/token exposure, disabled-account login/refresh blocking.
- **Tests:** backend admin/opportunity/report API tests; full backend suite + frontend tests/lint/build.
- **Depends on:** Phases 2-7.
- **Done when:** admin/opportunities/reports work with real data and server-side authorization. `[COMPLETED]`

### Phase 9 - Final testing, deployment and release preparation (`[PLANNED]`)
- **Functionality:** integration/security review, responsive verification, deployment configuration, final documentation pass.
- **Files:** tests, README, docs, deploy configuration.
- **Database:** production migration verification only (no resets).
- **Tests:** complete frontend and backend suites.
- **Depends on:** Phases 0-8.
- **Done when:** release is verified and documented. `[NOT STARTED]`

### Phase 10 - Personalized learning roadmaps (`[PLANNED]`)
- **Functionality:** priorities, milestones, exercises, projects, completion tracking from gap results.
- **Files:** `api/routes/roadmaps.py`, `services/roadmap.py`, Roadmap UI.
- **Database:** roadmaps, roadmap_items.
- **API:** `/api/v1/roadmaps`, `/api/v1/roadmap-items/{id}`.
- **Tests:** generation and completion.
- **Depends on:** Phase 8.
- **Done when:** roadmap reflects real gaps. `[NOT STARTED]`

### Phase 11 - Dashboard and progress tracking (`[PLANNED]`)
- **Functionality:** real stats, recent activity, charts built only from real data.
- **Files:** Dashboard page, charting dependency only if approved.
- **Database:** read-only aggregates if needed.
- **Tests:** rendering with real/mocked API data.
- **Depends on:** Phases 3-8.
- **Done when:** no fabricated numbers or fake charts. `[NOT STARTED]`

### Phase 14 - Assessment-gated verification, useful opportunities, and personalized roadmap (`[COMPLETED]`)
- **Functionality:**
  - Assessment-gated skill verification: passing threshold `60.0` derived server-side (`score_percentage >= 60.0`); passing attempts upsert `assessment_verified` metadata on `user_skills` in the same transaction (preserving declared fields; never downgrading; failed attempts leave the profile untouched). Skills/assessments UI shows verified vs self-declared badges, pass/fail status, pass mark, and links to verify/retake. Verification fields are rejected from client payloads.
  - Opportunities: extended types (`internship|job|entry_level|student_program|hackathon|competition|training`), `work_mode`, `eligibility`, filters + `sort=relevance`, deterministic per-user relevance with distinct evidence labels (assessment-verified / self-declared / GitHub-detected), honest empty states (no seeded/fake listings), admin form supports the new fields and admin responses omit relevance.
  - Learning roadmap: replaces the placeholder page with deterministic generation/refresh from an owned gap analysis (default latest), ordered steps (required-missing → required-partial → preferred-missing → preferred-partial), milestones, priority, why/action text, internal-only links, progress bar, completion toggle persisted via API, preserved completion history, empty/error/retry states, reduced-motion friendly.
- **Files:** backend `services/assessments.py`, `services/skills.py`, `services/evidence.py`, `services/opportunities.py`, `services/roadmaps.py`, `services/gap_analysis.py`, `models/opportunity.py`, `models/roadmap.py`, `schemas/{assessment,skill,opportunity,roadmap}.py`, `api/routes/{opportunities,roadmaps}.py`, `api/router.py`, migrations `0008_phase14_opportunities.py`, `0009_phase14_roadmaps.py`, tests `test_phase14_{verification,opportunities,roadmaps}.py`; frontend `types/{skills,assessments,opportunity,roadmap}.ts`, `pages/{Skills,Assessments,AssessmentInstructions,AssessmentResult,AssessmentHistory,Opportunities,OpportunityDetail,Roadmap}.tsx`, `pages/admin/AdminOpportunities.tsx`, `components/skills/SkillCard.tsx`, tests `phase14_{opportunities,roadmap}.test.tsx` plus extended `skills.test.tsx`/`assessments.test.tsx`. Also preserves the same-origin `/api` proxy fix (`frontend/src/lib/api.ts`, `frontend/.env.example`) and stale test URL fixes.
- **Database:** `0008_phase14_opportunities` (widened type check, `work_mode`, `eligibility`); `0009_phase14_roadmaps` (extended `roadmaps`/`roadmap_items`, constraints). Applied to dev DB in place with existing row counts preserved; no pass column added; no seeded opportunities/roadmaps.
- **API:** updated `/api/v1/skills`, `/api/v1/assessments/*`, `/api/v1/opportunities/*`; new `/api/v1/roadmaps`, `/api/v1/roadmaps/{id}`, `/api/v1/roadmaps/{id}/refresh`, `/api/v1/roadmaps/{id}/items`, `PATCH /api/v1/roadmap-items/{id}`.
- **Security:** pass/score/verification decided server-side; `extra="forbid"` rejects verification/ownership overrides; admin-only opportunity mutations/list; ownership enforced on all roadmap/skill/assessment/gap queries; CSRF on mutations; no fake data or external course/application links injected.
- **Tests:** full backend pytest (158 tests) + frontend Vitest (105 tests), `npx tsc -b`, `npm run build`, live API smoke test against the restarted dev backend with cleanup.
- **Depends on:** Phases 3-8, 11.
- **Done when:** passing assessments verify skills without trusting the client; opportunities are browseable and personally relevant with honest empty states; roadmaps generate/refresh/track progress from real gap analyses. `[COMPLETED]`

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