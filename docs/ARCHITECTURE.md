# Architecture Document

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md, docs/SRS.md

---

## 1. Overview

Mind the Gap AI is a **modular monolith**: one React single-page application talking to one FastAPI backend, backed by one Neon PostgreSQL database. There are no microservices, no external identity provider, no Kubernetes, and no mandatory paid AI APIs.

`[VERIFIED]` Current code still reflects an earlier Supabase-based backend foundation; it will be replaced in Phase 2. The target described here is the approved design.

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
- AI/NLP: spaCy, scikit-learn, and rule-based extraction (later phases); GitHub calls via httpx.

### 2.3 Database (Neon PostgreSQL)
- Application-owned `users` table; no external auth schema and no `auth.uid()` functions.
- UUID primary keys for all internal records; foreign keys reference application user UUID.
- Backend-enforced ownership; no provider-specific RLS policies.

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
├── backend/                    # Earlier Supabase foundation exists; replace in Phase 2
│   ├── app/
│   │   ├── main.py
│   │   ├── core/{config,security,errors}.py
│   │   ├── db/{base,session}.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── api/{router.py,routes/}
│   ├── alembic/                # Migration environment + versions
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

---

## 7. Data Flows (planned)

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
- Earlier backend foundation exists with Supabase-specific code that must be replaced in Phase 2.
- Only `GET /api/v1/health` exists as an API endpoint.

`[COMPLETED]` Phase 3 implements FastAPI authentication (register/login/refresh/logout/me) and profile read/update, with Argon2id, signed short-lived JWT cookies, rotating refresh families, CSRF double-submit validation and in-process rate limits. The frontend consumes these endpoints through its centralized API client.

`[VERIFIED]` Role model: `user_roles.role` (`user`/`admin`) is the authorization
role returned by `/auth/*`; `profiles.role` (`student`/`job_seeker`) is the
application role returned by `/profiles/me`. They are intentionally separate;
public registration assigns `user` + `student`, and the client cannot set either.
Authorization checks use the server-side authorization role only.

`[COMPLETED]` Phase 4 adds a database-backed Skills Management module: skill category/catalogue tables, user-owned skill records with proficiency, acquisition source, optional experience/evidence/notes, server-side search and filters, and a real summary. The frontend Skills page uses the centralized API client and existing UI components.

`[NOT COMPLETED]` GitHub, repository analysis, assessments, NLP, gap analysis, roadmaps, admin and opportunities are planned only.

---

## 9. Approval

This architecture supersedes the previous Supabase-based version. Changes must be documented here.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)