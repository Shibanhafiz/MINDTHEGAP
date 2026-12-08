# API Specification

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md, docs/SRS.md, docs/ARCHITECTURE.md, docs/DATABASE.md

---

## 1. Overview

Base URL: `http://localhost:8000/api/v1` (local development).  
Content-Type: `application/json`.  
All endpoints return JSON. Errors use:

```json
{ "detail": "Error message" }
```

Session: FastAPI sets HttpOnly cookies on login; browser sends them with `credentials: 'include'`. Mutations require an `X-CSRF-Token` header matching the CSRF cookie. No tokens are stored in browser storage.

Rate limits (in-process, per server worker): register 5/minute, login 10/minute,
refresh 30/minute, keyed by client IP. Multi-worker deployments require a shared
rate-limit store before relying on these limits globally; no external service is
added for the current single-worker architecture.

Status labels below distinguish the only currently implemented endpoint from planned endpoints.

---

## 2. Authentication (`[COMPLETED]` — Phase 3)

Implemented under `/api/v1/auth`. Access and refresh tokens are returned **only** as HttpOnly cookies; JSON responses never contain tokens or password hashes. All state-changing requests require the `X-CSRF-Token` header matching the `mtg_csrf_token` cookie. `GET /api/v1/auth/csrf` supplies the token. Registration, login and refresh are rate-limited in-process.

| Method | Path | Body | Response | Purpose |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | `{full_name, email, password}` | `201 {id, full_name, email}` | Validate, Argon2id hash, create user + profile. |
| POST | `/api/v1/auth/login` | `{email, password}` | `200 {id, email}` + cookies | Verify hash; set access/refresh/CSRF cookies. |
| POST | `/api/v1/auth/logout` | — | `204` | Revoke refresh token; clear cookies. |
| POST | `/api/v1/auth/refresh` | — | `200` + rotated cookies | Rotate refresh token; issue new access token. |
| GET | `/api/v1/auth/me` | — | `200 {id, full_name, email, role, profile}` | Restore session from cookie. |

Validation: email format, password ≥ 8 characters with letter and digit, duplicate email → `409`. Invalid credentials → `401`. Missing/invalid access token → `401`.

`[COMPLETED]` These endpoints exist and are wired to the frontend. `GET /me` returns
`{"user": {id, full_name, email, role}, "message": "Authenticated."}`. **Role
distinction:** the `role` in `/auth/*` responses is the *authorization* role from
`user_roles` (`user` or `admin`); the `role` in `/profiles/me` is the *application*
role from `profiles` (`student` or `job_seeker`). These are deliberately separate
concepts. Public registration always creates `user_roles.role = user` and
`profiles.role = student`; neither can be changed by the client. Login sets
`access_token` (15 minutes, HttpOnly, path `/`) and `refresh_token` (7 days,
HttpOnly, path `/api/v1/auth`). Refresh rotates the token family; reuse revokes the
whole family. Logout revokes the family and clears cookies.

---

## 3. Implemented endpoint

### GET /api/v1/health
No authentication required.

```json
{
  "status": "ok",
  "version": "0.1.0",
  "environment": "development",
  "database": {
    "status": "not_configured",
    "checked": false,
    "detail": "Supabase URL or service role key is not configured."
  }
}
```

`[VERIFIED]` This endpoint exists in the current backend. Its database status field will be reworked in Phase 2 to report Neon connectivity honestly (`healthy` / `unhealthy` / `not_configured`). The example above shows the current legacy detail text and is not a claim of live connectivity.

---

## 4. Skills (`[COMPLETED]` — Phase 4)

All student skill endpoints require authentication; the catalogue is public. Mutations require CSRF.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/skills/catalogue` | Categories and selectable catalogue skills. |
| GET | `/api/v1/skills` | Own skills; optional `search`, `category`, `proficiency`, `limit`, `offset`. |
| GET | `/api/v1/skills/summary` | Real counts: total, by proficiency, by category. |
| POST | `/api/v1/skills` | Add a catalogue skill to the current user. |
| GET | `/api/v1/skills/{user_skill_id}` | Read one own skill. |
| PATCH | `/api/v1/skills/{user_skill_id}` | Partial update of proficiency, source, experience, evidence or notes. |
| DELETE | `/api/v1/skills/{user_skill_id}` | Delete one own skill (204). |

Values: proficiency `beginner|intermediate|advanced`; acquisition `academic|self_learning|project|internship|certification|other`. Duplicate `(user_id, skill_id)` returns 409, unknown records 404, invalid input 422. Ownership is enforced in every query; no user id is accepted from the client. Catalogue seeding is a local command (`python seed_skills.py`), not an API operation.

## 5. Planned endpoints (Phases 5–11)

All are gated by FastAPI verification of the access token; identity is derived from the token.

### Profiles (`[COMPLETED]` — Phase 3)
- `GET /api/v1/profiles/me` → own profile.
- `PATCH /api/v1/profiles/me` → `{institution?, department?, education_level?, current_academic_year?, graduation_year?, bio?, location?}`.

### Skills (Phases 3, 5)
- `GET /api/v1/skills` → catalog.
- `GET /api/v1/users/me/skills` → own skills with evidence type.
- `POST /api/v1/users/me/skills`, `DELETE /api/v1/users/me/skills/{skill_id}`.

### GitHub (Phases 4–5)
- `GET /api/v1/github/auth-url`, `POST /api/v1/github/callback`.
- `GET /api/v1/github/repositories`, `PATCH /api/v1/github/repositories/{id}/select`.

### Assessments (Phase 6)
- `GET /api/v1/assessments`, `GET /api/v1/assessments/{id}`.
- `POST /api/v1/assessments/{id}/attempt`.

### Job descriptions and gap analysis (Phases 7–8)
- `POST /api/v1/job-descriptions`, `GET /api/v1/users/me/job-descriptions`.
- `POST /api/v1/gap-analysis` → `{id, results: [{skill, classification, explanation}], created_at}`.

### Roadmaps (Phases 9–10)
- `GET /api/v1/roadmaps`, `POST /api/v1/roadmaps`.
- `GET /api/v1/roadmaps/{id}/items`, `PATCH /api/v1/roadmap-items/{id}`.

### Opportunities and admin (Phase 11)
- `GET /api/v1/opportunities`.
- `GET/POST/PUT/DELETE /api/v1/admin/assessments`, `POST /api/v1/admin/opportunities` — admin role checked server-side.

---

## 6. Error Responses

| Status | Meaning |
|---|---|
| 400 | Validation / business error |
| 401 | Missing, expired, or invalid session |
| 403 | Insufficient role (e.g. non-admin) |
| 404 | Not found, or not owned by the authenticated user |
| 409 | Conflict (duplicate email/skill) |
| 422 | Pydantic request validation failure |
| 500 | Unexpected server error |

---

## 7. Approval

This API specification supersedes the previous Supabase-based version. Changes must be documented here.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)