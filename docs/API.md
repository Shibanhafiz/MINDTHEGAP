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

Status labels below mark which endpoints are implemented and which remain planned.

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

## 3. Health

### GET /api/v1/health
No authentication required. The endpoint executes a real `SELECT 1` against Neon and reports the result honestly.

```json
{
  "status": "ok",
  "version": "0.1.0",
  "environment": "development",
  "database": {
    "status": "healthy",
    "checked": true,
    "detail": null
  }
}
```

`database.status` is `healthy`, `unhealthy` or `not_configured`. An unhealthy database returns HTTP `503` with `status: "error"`; a missing configuration reports `not_configured` with `checked: false`. `[VERIFIED]` The health endpoint and real database query are covered by the backend test suite and were exercised against the configured Neon branch.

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

Evidence metadata (Phase 14): responses also include `evidence_type` (`assessment_verified` or null), `source` (e.g. `assessment:intermediate`), `confidence` (0–100 or null) and `verified` (boolean shorthand for `evidence_type == "assessment_verified"`). Self-declared skills stay self-declared (`verified: false`) and are never auto-verified from GitHub. `POST`/`PATCH` bodies reject verification fields (`evidence_type`, `source`, `confidence`, `verified`) with `422` (`extra="forbid"`); verification can only be earned by passing an assessment (section 5).

## 5. Assessments (`[COMPLETED]` — Phase 5)

The catalogue and skill detail are public. Attempts, answers, submission, results and history require authentication. Mutations require CSRF. A user can have at most one in-progress attempt per skill and difficulty; starting the same combination again resumes it.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/assessments/catalogue` | Skills with at least one available difficulty and active question counts per difficulty. |
| GET | `/api/v1/assessments/{skill_id}` | Skill detail, description, `questions_per_attempt` and difficulty availability. |
| POST | `/api/v1/assessments/{skill_id}/start` | Body `{difficulty}`. Creates an attempt (201) or resumes an in-progress one (200). |
| GET | `/api/v1/assessments/attempts?limit&offset` | Own paginated attempt history (`limit` 1–50, default 10). |
| GET | `/api/v1/assessments/attempts/{attempt_id}` | Own attempt with the exact served questions and options, plus current selections. |
| POST | `/api/v1/assessments/attempts/{attempt_id}/answers` | Body `{question_id, selected_option_id}`; insert or change an answer while in progress. |
| POST | `/api/v1/assessments/attempts/{attempt_id}/submit` | Server-side scoring; returns correct count, percentage and elapsed time. |
| GET | `/api/v1/assessments/attempts/{attempt_id}/result` | Submitted result with selected/correct options and explanations. |

Behaviour:

- Each attempt contains exactly 3 active questions. A difficulty is available only when it has at least 3 active questions.
- Answer keys, correctness flags and explanations are never returned before submission.
- Unanswered questions count as incorrect; `score_percentage` is rounded to 2 decimal places.
- In-progress answers can be changed. A submitted attempt is immutable: further answer changes and re-submission return `409`.
- Ownership failures return `404`; a question or option that does not belong to the attempt/question returns `400`; requesting a result before submission or starting an unavailable difficulty returns `409`; invalid difficulty values return `422`.
- Question bank seeding: `python seed_assessments.py` from `backend/` (idempotent; 72 questions across 8 catalogue skills, 3 difficulties per skill and 3 questions per difficulty). It never overwrites existing questions or attempts.
- Passing rule (Phase 14): `pass_threshold` is `60.0` in the catalogue, skill detail, submit response, result response, and history response. `passed` is derived deterministically server-side as `score_percentage >= 60.0` for submitted attempts (including historical attempts; no stored pass column exists) and is `null` for in-progress attempts. The client never supplies a score, pass flag, or verification state.
- Assessment-gated verification: when a submitted attempt passes, the server upserts the user's `UserSkill` for that skill in the same transaction. An existing row keeps its declared `proficiency_level`, `acquisition_source`, `years_of_experience`, `evidence_url` and `notes`, and only upgrades `evidence_type` to `assessment_verified`, `source` to `assessment:<difficulty>` and `confidence` to `round(score)` when the new evidence is stronger (higher confidence, or equal confidence with higher difficulty). If no profile row exists, one is created with proficiency = passed difficulty. A failed attempt leaves the profile unchanged, and a previously verified row is never downgraded.

## 6. Other implemented endpoints

### Profiles (`[COMPLETED]` — Phase 3)
- `GET /api/v1/profiles/me` → own profile.
- `PATCH /api/v1/profiles/me` → `{institution?, department?, education_level?, current_academic_year?, graduation_year?, bio?, location?}`.

## 7. GitHub repository analysis (`[COMPLETED]` - Phase 6)

Public-repository analysis only. No GitHub OAuth, no private repository access, and no repository code execution. All endpoints require authentication; mutating endpoints require CSRF. Ownership is enforced by `user_id` from the verified session and non-owned records return `404`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/github/repositories/analyze` | Body `{repository_url}`. Validates URL, fetches public GitHub metadata/languages/tree/selected manifests/README, stores repository + analysis evidence, returns `AnalysisDetail` (201). |
| GET | `/api/v1/github/repositories` | List current user's analyzed repositories with latest-analysis summary. |
| GET | `/api/v1/github/repositories/{repository_id}` | Latest analysis detail for an owned repository. |
| GET | `/api/v1/github/repositories/{repository_id}/analyses` | Analysis history for an owned repository (newest first). |
| GET | `/api/v1/github/analyses/{analysis_id}` | One owned analysis detail by analysis id. |
| DELETE | `/api/v1/github/repositories/{repository_id}` | Delete an owned repository and cascaded analyses/evidence (204). |

## 8. Job description analysis and skill gap detection (`[COMPLETED]` - Phase 7)

Deterministic, catalogue-based JD analysis. No paid AI API and no advanced NLP/LLM model is used. All endpoints require authentication; mutating endpoints require CSRF. Ownership is enforced by `user_id` from the verified session and non-owned records return `404`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/gap-analysis/analyze` | Body `{title?, company?, raw_text}`. Validates input, extracts catalogue skills from raw text, compares against user evidence, stores JD + analysis snapshot, returns `GapAnalysisDetail` (201). |
| GET | `/api/v1/gap-analysis?limit=&offset=` | List current user's saved analyses (newest first) with summary counts. |
| GET | `/api/v1/gap-analysis/{analysis_id}` | Return one owned analysis detail. |
| DELETE | `/api/v1/gap-analysis/{analysis_id}` | Delete one owned analysis and its owned job description (204). |

Request:

```json
{
  "title": "Junior Backend Developer Intern",
  "company": "Example Labs",
  "raw_text": "Requirements: Python, FastAPI, PostgreSQL, Git. Nice to have: Docker, React."
}
```

Validation:
- `title` optional, max 200 chars (trimmed; empty becomes null).
- `company` optional, max 200 chars (trimmed; empty becomes null).
- `raw_text` required, trimmed, min 20 chars, max 20,000 chars.
- Pydantic validation failures return `422`; service-level validation failures return `400`.

`GapAnalysisDetail` response (shape):

```json
{
  "id": "uuid",
  "job_description_id": "uuid",
  "title": "...",
  "company": "...",
  "raw_text": "...",
  "created_at": "2026-...",
  "required_skill_count": 4,
  "preferred_skill_count": 2,
  "matched_skill_count": 1,
  "partial_skill_count": 2,
  "missing_skill_count": 3,
  "extracted_required_skills": [
    {"skill_id":"uuid","skill_name":"Python","category_name":"Programming Languages","requirement_type":"required","matched_text":"Python","evidence_snippet":"..."}
  ],
  "extracted_preferred_skills": [],
  "unmatched_terms": ["Kubernetes"],
  "skill_results": [
    {
      "skill_id":"uuid",
      "skill_name":"Python",
      "category_name":"Programming Languages",
      "requirement_type":"required",
      "status":"matched|partial|missing",
      "explanation":"...",
      "matched_text":"Python",
      "evidence":[{"kind":"declared_skill|assessment|github_repository","label":"...","detail":"..."}],
      "recommended_action":"..."
    }
  ],
  "recommendations": [
    {"priority":1,"skill_name":"Git","requirement_type":"required","reason":"...","action":"..."}
  ],
  "limitations": ["..."]
}
```

Behaviour and limits:
- JD text is treated as untrusted input. It is stored as plain text and rendered as plain text by the frontend (no HTML execution).
- Extraction is deterministic and catalogue-based (existing `skills`/aliases/boundary-aware matching). It may miss skills not present in the catalogue/alias map and may misclassify requirement type in unusually formatted JDs.
- Required vs preferred is a heuristic based on nearby section headings (`Requirements`/`Must have` vs `Nice to have`/`Preferred`/`Bonus` etc.); default is required when no preferred section applies.
- Unmatched technical terms are heuristic candidates for manual review; they are not confirmed skills and are not auto-added to the catalogue/profile.
- Evidence comparison uses actual stored evidence only: declared `user_skills` (self-declared, not independently verified), submitted assessment attempts (evidence only; does not auto-change proficiency), and GitHub repository technology detections (repository evidence, not proof of authorship/proficiency).
- Status meanings: `matched` = submitted assessment evidence exists; `partial` = declared skill and/or GitHub evidence exists without submitted assessment evidence; `missing` = no supporting evidence found. Preferred skills are reported separately and prioritized after required gaps.
- Recommendations are rule-based priority ordering (required missing, required partial, preferred missing, preferred partial). No course/certification/market-stat guarantees are generated.
- The endpoint stores the submitted JD and analysis snapshot; it does not modify `user_skills`, assessment records, or GitHub analysis records.


Request:

```json
{ "repository_url": "https://github.com/owner/repository" }
```

`AnalysisDetail` response (shape):

```json
{
  "id": "uuid",
  "repository": {
    "id": "uuid",
    "github_owner": "owner",
    "repository_name": "repository",
    "repository_url": "https://github.com/owner/repository",
    "description": "...",
    "primary_language": "Python",
    "default_branch": "main",
    "visibility": "public",
    "last_analyzed_at": "2026-...",
    "analysis_status": "completed",
    "detected_technologies_count": 3,
    "updated_at": "2026-..."
  },
  "status": "completed",
  "analyzed_at": "2026-...",
  "completed_at": "2026-...",
  "summary": "...",
  "readme_summary": "...",
  "languages": [{ "language_name": "Python", "bytes_count": 123, "percentage": 99.5 }],
  "technologies": [{
    "technology_name": "React",
    "skill_id": "uuid-or-null",
    "skill_name": "React",
    "detection_source": "dependency",
    "evidence_description": "react listed in package.json dependencies/devDependencies",
    "confidence_level": "strong"
  }],
  "files": [{ "file_path": "package.json", "file_type": "config", "evidence_category": "dependency" }],
  "warnings": ["Repository evidence is not proof of individual authorship."]
}
```

Behaviour and limits:

- URL is strictly validated: HTTPS only, `github.com` only, no credentials/port/query/fragment, exactly `/owner/repo` (optional trailing slash or `.git` normalized). Any other input is rejected with `400`.
- GitHub calls use a fixed configured base URL (`https://api.github.com` by default), server-constructed paths only, 10s timeout, redirects disabled, bounded file reads (64KB), bounded tree scan (2000 entries / 500 relevant paths) and bounded manifest fetches (20 files).
- Only public repositories are analyzed. GitHub 404 is reported as not found/private/unavailable (`404`). GitHub rate limit (`429` or `403` with `x-ratelimit-remaining: 0`) is reported as `429`. Other GitHub access failures are reported as `403`; network/upstream failures as `502`.
- Analysis is synchronous and stored as a completed record; re-analyzing the same repo (same user + GitHub repo id) reuses the repository row and inserts a new analysis history row.
- Languages come from GitHub `/languages` bytes (percentages); if unavailable, a fallback counts supported source-file extensions in the inspected tree.
- Technologies are deterministic evidence from selected files/manifests/workflows only; README text is summarized as untrusted display text and is not used as technology evidence.
- Confidence: `strong` = explicit manifest/dependency/config/workflow evidence; `moderate` = source-file/language-presence evidence; `limited` = weaker evidence (reserved by schema; current detector emits strong/moderate).
- Detected technologies are mapped to the existing skills catalogue when names match; mapping does not add skills to a profile and does not change proficiency/assessment scores.
- Repository evidence is not proof of individual authorship or practical proficiency.

## 9. Admin, opportunities, and reports (`[COMPLETED]` - Phase 8)

All admin endpoints require an authenticated admin role (`user_roles.role == "admin"`) enforced server-side. Mutating endpoints require CSRF. Admins never receive password hashes, tokens, or private credentials.

### Admin
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/admin/stats` | Live platform counts (users/active/disabled, skills, submitted assessments, gap analyses, opportunities, published opportunities, open reports). |
| GET | `/api/v1/admin/users?limit=&offset=&q=` | Paginated user list (safe fields only). |
| PATCH | `/api/v1/admin/users/{user_id}` | Body `{is_active}`. Disable/reactivate account (cannot disable self; cannot disable last admin). |
| GET | `/api/v1/admin/assessment-questions?limit=&offset=&skill_id=&difficulty=` | Paginated question-bank list with options. |
| POST | `/api/v1/admin/assessment-questions` | Create question + options (exactly one correct option). |
| PATCH | `/api/v1/admin/assessment-questions/{question_id}` | Update question fields; option replacement blocked when answers exist. |

### Opportunities (`[EXTENDED]` - Phase 14)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/opportunities?q=&opportunity_type=&location=&experience_level=&work_mode=&sort=&limit=&offset=` | Authenticated browse of published+active opportunities (`sort=newest` default or `sort=relevance`). |
| GET | `/api/v1/opportunities/{opportunity_id}` | Authenticated detail (published+active only), including personal `relevance`. |
| GET | `/api/v1/opportunities/admin?q=&opportunity_type=&location=&experience_level=&work_mode=&include_inactive=&limit=&offset=` | Admin list including drafts/archived (`relevance` is always `null`). |
| GET | `/api/v1/opportunities/admin/{opportunity_id}` | Admin detail including drafts/archived (`relevance` is always `null`). |
| POST | `/api/v1/opportunities` | Admin create (validated http/https URL, deadline, skills). |
| PATCH | `/api/v1/opportunities/{opportunity_id}` | Admin update/publish/unpublish/archive. |
| DELETE | `/api/v1/opportunities/{opportunity_id}` | Admin delete. |

Phase 14 extensions:
- `opportunity_type`: `internship|job|entry_level|student_program|hackathon|competition|training`.
- `work_mode`: nullable `remote|hybrid|onsite`; `eligibility`: optional free-text eligibility note (trimmed, length-limited).
- `q` matches title, company, description, location, eligibility, and required/preferred skill text. `work_mode` filters exactly.
- Relevance (`relevance` on browse/detail responses; null in admin responses): deterministic, rule-based fit computed only from the authenticated user's own evidence — passed assessments (`assessment_verified`), self-declared `UserSkill` rows (`declared`), and GitHub-detected catalogue skills (`github_detected`). Each matched skill lists its distinct evidence kinds; GitHub or declared evidence is never reported as assessment-verified.
  - `level`: `strong` when `match_score >= 70`, `moderate` when `>= 40`, `limited` when `< 40`, `unscored` when the listing has no required skills (`match_score` is null).
  - `match_score`: rounded percentage of required skills with at least one evidence kind.
  - `matched_required` / `matched_preferred`: `{skill_name, evidence[]}`; `missing_required` / `missing_preferred`: skill names with no evidence; `summary`: human-readable sentence with separate verified / self-declared-only / GitHub-only counts.
  - `sort=relevance` orders by score descending (unscored last), then newest. No generative AI, no fabricated matches.
- The database is never seeded with invented opportunities; an empty database returns an empty list and the UI shows an honest empty state.

### Reports
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/reports` | Authenticated user creates report (validated target, duplicate-open guard). |
| GET | `/api/v1/reports/admin?status=&target_type=&limit=&offset=` | Admin report list. |
| GET | `/api/v1/reports/admin/{report_id}` | Admin report detail. |
| PATCH | `/api/v1/reports/admin/{report_id}` | Admin status/resolution note update. |

Validation/safety: opportunity URLs must be http/https; report text length-limited; ownership/role enforced server-side; no invented job openings (admin-managed listings; demo content must be labeled).

## 10. Learning roadmaps (`[COMPLETED]` - Phase 14)

Deterministic, rule-based roadmap generation from an owned gap analysis. No generative AI or external course/application links are produced. All endpoints require authentication; mutating endpoints require CSRF. Ownership is enforced by `user_id` from the verified session; non-owned records return `404`. Request bodies use `extra="forbid"`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/roadmaps` | List the current user's roadmaps (newest first) with progress summaries. |
| POST | `/api/v1/roadmaps` | Body `{gap_analysis_id?}`. Generates a roadmap from an owned gap analysis (default: latest). Returns `201` when created, `200` when an existing roadmap for that `(user, gap_analysis)` is refreshed in place. |
| GET | `/api/v1/roadmaps/{roadmap_id}` | Roadmap detail with ordered items. |
| POST | `/api/v1/roadmaps/{roadmap_id}/refresh` | Recompute items from the linked gap analysis and current evidence. Returns `409` if the linked gap analysis was deleted. |
| GET | `/api/v1/roadmaps/{roadmap_id}/items` | Ordered items for an owned roadmap. |
| PATCH | `/api/v1/roadmap-items/{item_id}` | Body `{is_completed}` only. Sets/clears completion and `completed_at`. |

Generation and refresh rules:
- Items are derived from the gap analysis snapshot combined with current evidence (the same `evaluate_gap_skills` rules as section 8: `matched` = submitted assessment evidence, `partial` = declared and/or GitHub evidence without assessment, `missing` = no evidence). Existing gap-analysis status and recommendation rules are unchanged.
- One item per gap skill, ordered: required-missing (`type=learning`, `priority=high`, milestone `Required skills`) → required-partial (`type=verification`, `priority=high`) → preferred-missing (`type=learning`, `priority=medium`, milestone `Preferred skills`) → preferred-partial (`type=verification`, `priority=low`).
- Each item exposes `skill_id`, `skill_name`, `requirement_type`, `priority`, `title`, `description`, `why_it_matters`, `recommended_action`, `order_index`, `is_completed`, `completed_at`.
- Refreshing is idempotent and never duplicates `(skill_id, type)` items. Completion state (`is_completed`, `completed_at`) is preserved for matching items; obsolete uncompleted items are removed; obsolete completed items are retained as history with `milestone="Completed earlier"` appended after open items.
- Roadmap progress summary fields: `total_items`, `completed_items`, `progress_percentage` (integer 0–100, 0 when no items).
- Deleting a gap analysis sets `roadmaps.gap_analysis_id` to null (SQLite test parity: explicit update as well as FK `ON DELETE SET NULL`). Refreshing such a roadmap returns `409`.
- Unknown gap analysis or roadmap/item ids return `404`; invalid bodies return `422`.

## 11. Planned endpoints

No additional roadmap, opportunity, or admin endpoints are planned beyond those implemented in sections 9-10. Deployment/release work remains tracked in `docs/IMPLEMENTATION_PLAN.md`.

---

## 9. Error Responses

| Status | Meaning |
|---|---|
| 400 | Validation / business error, such as an answer that does not belong to the attempt |
| 401 | Missing, expired, or invalid session |
| 403 | Insufficient role (e.g. non-admin), or missing CSRF token |
| 404 | Not found, or not owned by the authenticated user |
| 409 | Conflict (duplicate email/skill, already-submitted attempt, unavailable assessment, result before submission) |
| 422 | Pydantic request validation failure |
| 500 | Unexpected server error |

---

## 10. Approval

This API specification supersedes the previous Supabase-based version. Changes must be documented here.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)