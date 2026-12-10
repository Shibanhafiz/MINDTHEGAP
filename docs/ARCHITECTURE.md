# Architecture Document

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md, docs/SRS.md

---

## 1. Overview

Mind the Gap AI is a **modular monolith**: one React single-page application talking to one FastAPI backend, backed by one Neon PostgreSQL database. There are no microservices, no external identity provider, no Kubernetes, and no mandatory paid AI APIs.

`[VERIFIED]` Phases 0–5 are implemented and verified: frontend foundation, Neon/SQLAlchemy/Alembic backend, authentication and profiles, skills management, and MCQ skill assessments. The target described here is the approved design; remaining work is GitHub integration, coding challenges, NLP, gap analysis, roadmaps and admin.

```mermaid
flowchart TB
    Browser[React 19 + Vite + TypeScript SPA]
    API[FastAPI modular monolith]
    DB[(Neon PostgreSQL)]
    GH[GitHub REST API]

    Browser -->|REST JSON / cookie session / CSRF header| API
    API -->|SQLAlchemy 2.x| DB
    API -->|httpx| GH
```

---

## 2. Layer Responsibilities

### 2.1 Frontend (React + Vite + TypeScript + Tailwind)
- Renders pages and reusable UI components; client-side routing with React Router.
- Calls the backend through one centralized API client (`src/lib/api.ts`) using `credentials: 'include'`.
- Holds no tokens in `localStorage`/`sessionStorage`; session state comes from `GET /api/v1/auth/me`.
- Sends a CSRF header on cookie-authenticated mutations.
- Renders charts with Recharts only from real backend data (Phase 10).
- Handles loading, authenticated, unauthenticated, and backend-unavailable states.

### 2.2 Backend (FastAPI)
- Authentication: Argon2id hashing, signed JWT access tokens, HttpOnly cookies, refresh-token rotation, CSRF validation.
- Authorization: identity from verified token; ownership checks in services; admin role from application `user_roles` table.
- Business logic in `services/`; versioned routes in `api/routes/`; validation with Pydantic schemas.
- Database access through SQLAlchemy 2.x models/sessions; migrations through Alembic.
- AI/NLP: Phase 7 uses deterministic, catalogue-based keyword/alias extraction (no paid AI API / no LLM). spaCy/scikit-learn remain future options only if later phases explicitly adopt them; GitHub calls via httpx.

### 2.3 Database (Neon PostgreSQL)
- Application-owned `users` table; no external auth schema and no `auth.uid()` functions.
- UUID primary keys for all internal records; foreign keys reference application user UUID.
- Backend-enforced ownership; no provider-specific RLS policies.

### 2.4 Phase 7 gap-analysis flow (`[COMPLETED]`)

### 2.5 Phase 8 admin/opportunities/reports (`[COMPLETED]`)
- Admin-only routes guarded by server-side role check (`require_admin` + authenticated user). Disabled accounts blocked at auth/current-user.
- Opportunities: admin CRUD/publish/archive; authenticated public browse/detail for published+active listings; URL/text validation.
- Reports: authenticated user submission with target validation/duplicate-open guard; admin list/detail/status/resolution note.


```mermaid
flowchart LR
    UI[Career page] -->|POST /api/v1/gap-analysis/analyze + CSRF| API[gap_analysis route]
    API --> SVC[gap_analysis service]
    SVC --> EX[skill_extraction service]
    EX --> CAT[(skills catalogue)]
    SVC --> US[(user_skills)]
    SVC --> AS[(assessment_attempts)]
    SVC --> GH[(github_repositories/technologies)]
    SVC --> JD[(job_descriptions)]
    SVC --> GA[(gap_analyses)]
    GA --> UI2[Career detail/history]
```

- Input: authenticated user submits title/company/raw JD text.
- Extraction: deterministic catalogue/alias/boundary matching; required/preferred section heuristic; unmatched technical terms returned for review.
- Evidence comparison: declared skills + submitted assessment evidence + GitHub repository technology evidence (read-only).
- Output: stored JD + analysis snapshot with matched/partial/missing results, explanations, recommendations, and limitations.
- Safety: JD treated as untrusted plain text; no auto-mutation of user skills or assessment records.

---

## 3. Authentication Flow (`[COMPLETED]` — Phase 3)

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as FastAPI /api/v1/auth
    participant D as Neon PostgreSQL

    U->>A: POST /register {full_name, email, password}
    A->>A: Validate input; Argon2id hash
    A->>D: INSERT users + profiles (one transaction)
    A-->>U: 201 Created (no password returned)

    U->>A: POST /login {email, password}
    A->>D: Load user by email; verify hash
    A->>A: Sign short-lived JWT; create refresh token
    A-->>U: Set HttpOnly access + refresh cookies, CSRF cookie

    U->>A: GET /me (cookie)
    A->>A: Verify JWT signature/exp/iss/aud; CSRF not needed for GET
    A-->>U: User + profile JSON

    U->>A: POST /profile (cookie + X-CSRF-Token)
    A->>A: Verify JWT + CSRF; derive user id from token
    A->>D: UPDATE ... WHERE user_id = verified user id
    A-->>U: Updated profile
```

**Rules:**
- Passwords are never stored in plaintext and never returned by any API.
- Access tokens are short-lived (about 15–30 minutes) and live in `HttpOnly` cookies.
- Refresh tokens rotate on use, are stored hashed, and are revoked on logout.
- CSRF protection: `SameSite=Lax/Strict` plus a double-submit CSRF token on mutations.
- Identity always comes from the verified token — never from a request body or client metadata.
- Production requires HTTPS so `Secure` cookies work.

---

## 4. Target Directory Structure

```
mind-the-gap-AI/
├── docs/                       # Approved documentation
├── frontend/                   # Implemented in Phase 1
│   ├── src/
│   │   ├── components/{ui,layout}/
│   │   ├── pages/
│   │   ├── hooks/              # useAuth (API-ready auth context)
│   │   ├── lib/                # api.ts (centralized client)
│   │   ├── types/
│   │   └── tests/
│   ├── .env.example
│   └── package.json
├── backend/                    # Implemented (Phases 2–5)
│   ├── app/
│   │   ├── main.py
│   │   ├── core/{config,security,errors}.py
│   │   ├── db/{base,session}.py
│   │   ├── models/            # identity, skills, assessments
│   │   ├── schemas/
│   │   ├── services/          # auth, profiles, skills, assessments, seeds
│   │   └── api/{router.py,routes/}
│   ├── alembic/                # Migration environment + versions (0001–0004)
│   ├── tests/
│   └── requirements.txt
└── README.md
```

---

## 5. Database Access

- `DATABASE_URL` (pooled Neon endpoint, `-pooler`, `sslmode=require`) for application traffic.
- `DATABASE_URL_UNPOOLED` (direct endpoint) for Alembic migrations.
- SQLAlchemy engine created at startup and disposed at shutdown; `pool_pre_ping=True`; short transactions with explicit commit/rollback.
- All queries use bound parameters (SQLAlchemy), never string interpolation.
- Health check performs a real query (`SELECT 1`) and reports honest status.

---

## 6. Security Design

| Concern | Approach |
|---|---|
| Secrets | Environment variables only; `.env.example` committed, `.env` never committed. |
| Passwords | Argon2id hashing with per-password salt; hashes only in DB. |
| Session | HttpOnly cookies; short-lived JWT access token; rotating refresh token; revocation on logout. |
| CSRF | SameSite cookies + double-submit CSRF token header on mutations. |
| Authorization | Identity from verified JWT; user-scoped queries filtered by application user UUID; admin role checked server-side. |
| GitHub token | Encrypted at rest, backend-only, never returned to frontend. |
| Input validation | Pydantic models on backend; form validation on frontend. |
| Assessment integrity | Questions and the exact served set are stored server-side; answer keys, correctness flags and explanations are never returned before submission. Scoring is server-side, and submitted attempts are immutable. |

---

## 7. Data Flows (implemented and planned)

### Assessment → verified result (implemented Phase 5)
User browses the assessment catalogue → chooses a skill and difficulty → the backend starts a new 3-question attempt or resumes an existing in-progress one → the exact served questions are persisted in `assessment_attempt_questions` → answer selections are saved per question while the attempt is in progress → submit triggers server-side scoring from `assessment_options.is_correct`, stores correct count, percentage and elapsed time → the result endpoint returns the selected/correct options and explanations. Answer keys are never exposed before submission, and a submitted attempt cannot be changed. The Skills page can display the latest result without changing the user's saved proficiency.

### GitHub → skill evidence
User connects GitHub → backend stores encrypted token → backend lists public repositories → user selects repositories → backend detects languages/technologies → `user_skills` rows with `repository_detected` evidence → UI shows evidence sources. No proficiency claim is made.

### Job description → gap analysis
User pastes JD → spaCy/rule-based extraction → `job_descriptions` + extracted skills → compare against `user_skills` and assessment results → `gap_analyses.results` JSON with matched / partially demonstrated / missing / unassessed and explanations → UI displays classifications.

### Gap analysis → learning roadmap
Missing/partial skills become prioritized milestones with exercises and project suggestions → `roadmap_items` → user checks items complete → dashboard shows real progress.

---

## 8. Implementation Status

`[VERIFIED]`
- Phase 1 frontend foundation exists: layout, routing, design system, landing page, dashboard shell.
- Phase 2 backend foundation uses SQLAlchemy 2.x + psycopg 3 against Neon, with Alembic migrations and a real database health check.
- The frontend consumes all implemented endpoints through the centralized API client.

`[COMPLETED]` Phase 3 implements FastAPI authentication (register/login/refresh/logout/me) and profile read/update, with Argon2id, signed short-lived JWT cookies, rotating refresh families, CSRF double-submit validation and in-process rate limits. The frontend consumes these endpoints through its centralized API client.

`[VERIFIED]` Role model: `user_roles.role` (`user`/`admin`) is the authorization
role returned by `/auth/*`; `profiles.role` (`student`/`job_seeker`) is the
application role returned by `/profiles/me`. They are intentionally separate;
public registration assigns `user` + `student`, and the client cannot set either.
Authorization checks use the server-side authorization role only.

`[COMPLETED]` Phase 4 adds a database-backed Skills Management module: skill category/catalogue tables, user-owned skill records with proficiency, acquisition source, optional experience/evidence/notes, server-side search and filters, and a real summary. The frontend Skills page uses the centralized API client and existing UI components.

`[COMPLETED]` Phase 5 adds multiple-choice skill assessments: a seeded question bank, public catalogue/detail, authenticated 3-question attempts with autosaved answers, server-side scoring, result review with explanations, paginated history, and latest-result display on the Skills page. Submitted attempts are immutable and answer keys are not exposed pre-submission.

`[NOT COMPLETED]` GitHub integration/repository analysis, coding challenges, automatic `assessment_verified` skill marking, NLP, gap analysis, roadmaps, admin and opportunities are planned only.

---

## 9. Approval

This architecture supersedes the previous Supabase-based version. Changes must be documented here.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)

### 8.5 GitHub repository analysis security (Phase 6)

- Public repositories only; no GitHub OAuth tokens and no private repository access.
- Strict URL validation before any network call: HTTPS only, host `github.com` only, no credentials/port/query/fragment, exactly one owner/repo path segment, optional `.git` suffix normalized.
- SSRF controls: fixed configured GitHub API base URL (`https://api.github.com` default), server-constructed API paths only, redirects disabled, 10s timeout, bounded response/file/tree/manifest reads.
- GitHub error handling: 404 -> not found/private/unavailable; 403+`x-ratelimit-remaining: 0` or 429 -> rate limited (429); other 403 -> access denied; network/invalid upstream payload -> safe 502.
- README content is treated as untrusted text and summarized as plain display text; it is never rendered as HTML and never used as technology evidence.
- No repository code execution, dependency installation, or script evaluation.
- Repository endpoints require authentication; analyze/delete require CSRF; all repository/analysis queries are scoped by authenticated `user_id` (non-owned records return 404).
