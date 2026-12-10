# Software Requirements Specification (SRS)

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Derived from:** docs/PRD.md

---

## 1. Introduction

### 1.1 Purpose
This SRS defines the functional and non-functional requirements for Mind the Gap AI, a web platform that helps students and job seekers assess technical skills, identify career gaps, and follow personalized learning roadmaps.

### 1.2 Scope
The system covers FastAPI-managed authentication, profiles, skill management, GitHub integration, skill assessments, job-description analysis, career gap analysis, learning roadmaps, opportunity management, and admin dashboard.

### 1.3 Definitions
- **Skill Evidence:** Proof that a user possesses a skill, either from GitHub repository analysis (repository-detected) or from passing an assessment (assessment-verified). Repository activity is evidence, not proof of proficiency.
- **Gap Analysis:** Comparison between job-description requirements and user skill evidence, producing matched / partially demonstrated / missing / unassessed classifications with explanations.
- **Learning Roadmap:** A prioritized list of milestones, exercises, and project suggestions derived from identified gaps.

---

## 2. Functional Requirements

### 2.1 Authentication and Onboarding

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-AUTH-01 | Registration with full name, email, password | FastAPI validates input, hashes password with Argon2id, creates `users` + `profiles` in one transaction; duplicate email → 409. | `[COMPLETED]` (Phase 3) |
| SRS-AUTH-02 | Login | FastAPI verifies password hash and sets HttpOnly access/refresh cookies; protected routes become accessible. | `[COMPLETED]` (Phase 3) |
| SRS-AUTH-03 | Logout | Refresh token revoked; cookies cleared. | `[COMPLETED]` (Phase 3) |
| SRS-AUTH-04 | Protected routes | Frontend shows loading while session is checked; redirects unauthenticated users to login; backend rejects missing/invalid tokens with 401. | `[COMPLETED]` (Phase 3) |
| SRS-AUTH-05 | Onboarding flow | New users select role, education level, and interest areas. | Planned (Phase 3 follow-up) |
| SRS-AUTH-06 | No secrets in frontend | Backend secrets (JWT secret, DB URLs, GitHub secret) never appear in `VITE_*` variables or frontend code. | `[COMPLETED]` (Phase 3) |
| SRS-AUTH-07 | Session handling | Short-lived signed JWT access token in HttpOnly cookie; refresh-token rotation; CSRF token required for cookie-authenticated mutations. | `[COMPLETED]` (Phase 3) |

### 2.2 User Profiles

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-PROF-01 | Create and edit profile | `profiles.id` references `users.id`; fields: institution, department, education level, current academic year, graduation year, bio, location. | `[COMPLETED]` (Phase 3) |
| SRS-PROF-02 | View own profile | Authenticated user can view only their profile; identity from verified token. | `[COMPLETED]` (Phase 3) |
| SRS-PROF-03 | No GitHub required | Users without GitHub can use profiles, assessments, and career analysis. | `[COMPLETED]` for profiles, skills and MCQ assessments; career analysis pending |

### 2.3 Skill Management

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-SKILL-01 | Add a skill | User can add a technical skill with name and category. | `[COMPLETED]` (Phase 4) |
| SRS-SKILL-02 | Edit / remove a skill | User can update or delete their own skills. | `[COMPLETED]` (Phase 4) |
| SRS-SKILL-03 | Evidence type | Each skill tagged `repository_detected` or `assessment_verified`. | Manual tags `[COMPLETED]` (Phase 4); automatic evidence pending (Phase 6) |
| SRS-SKILL-04 | View skill list | User sees skills with evidence type and source. | `[COMPLETED]` (Phase 4); latest assessment result shown (Phase 5) |

### 2.4 GitHub Integration

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-GH-01 | Connect GitHub | GitHub OAuth configured; token stored encrypted, backend-only. | `[PLANNED]` (not implemented in Phase 6) |
| SRS-GH-02 | Public repo URL analysis | User submits a public `https://github.com/owner/repo` URL; backend validates strictly and analyzes via fixed GitHub API endpoints. | `[COMPLETED]` Phase 6 |
| SRS-GH-03 | Evidence only | Detected technologies/languages are stored as evidence with confidence/source; no authorship/proficiency claims; no user_skills/proficiency mutation. | `[COMPLETED]` Phase 6 |
| SRS-GH-04 | Security/ownership | Auth required; CSRF on analyze/delete; owner-scoped queries (404 for non-owned); no redirects/arbitrary fetch/code execution; README treated as untrusted text. | `[COMPLETED]` Phase 6 |
| SRS-GH-02 | List repositories | Backend fetches public repository information via httpx. | Planned (Phase 4) |
| SRS-GH-03 | Select repositories | User selects repositories to analyse. | Planned (Phase 4) |
| SRS-GH-04 | Detect technologies | Languages/technologies detected from repository evidence. | Planned (Phase 6) |
| SRS-GH-05 | No proficiency claim | UI never states repository activity proves proficiency. | Planned (Phase 6) |

### 2.5 Skill Assessments

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-ASSESS-01 | MCQs | Assessment can contain MCQs with one correct answer. | `[COMPLETED]` (Phase 5) — 4 options, exactly one correct |
| SRS-ASSESS-02 | Coding challenges | Programming challenges with test cases where feasible. | Deferred; not implemented in Phase 5 |
| SRS-ASSESS-03 | Evaluate answers | System scores answers using defined rules/test cases. | `[COMPLETED]` for MCQ (Phase 5, server-side scoring); coding pending |
| SRS-ASSESS-04 | Store results | Attempts stored with user id and timestamp. | `[COMPLETED]` (Phase 5) |
| SRS-ASSESS-05 | Verify skill | Passing marks related skill `assessment_verified`. | Planned; Phase 5 displays the latest result without changing saved proficiency |

### 2.6 Job-Description Analysis

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-JD-01 | Paste JD | User submits plain-text job description. | Planned (Phase 7) |
| SRS-JD-02 | Extract skills | spaCy + rule-based extraction; only skills present in text are extracted. | Planned (Phase 7) |
| SRS-JD-03 | Store analysis | Stored with user id and timestamp. | Planned (Phase 7) |

### 2.6 Job Description Analysis (`[COMPLETED - Phase 7]`)

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-JD-01 | Accept job description | Authenticated user can submit optional title/company and required JD text (min 20, max 20,000 chars). | Completed (Phase 7) |
| SRS-JD-02 | Extract skills | Deterministic catalogue/alias/boundary matching extracts skills present in text; no paid AI/LLM claim. | Completed (Phase 7) |
| SRS-JD-03 | Required/preferred + unmatched | Extraction distinguishes required/preferred via section-heading heuristic and returns unmatched technical terms for review. | Completed (Phase 7) |
| SRS-JD-04 | Store analysis | JD and analysis snapshot stored with authenticated user ownership and timestamps. | Completed (Phase 7) |
| SRS-JD-05 | Input safety | JD treated as untrusted plain text; validation/auth/CSRF/ownership enforced. | Completed (Phase 7) |

### 2.6 Job Description Analysis (`[COMPLETED - Phase 7]`)

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-JD-01 | Accept job description | Authenticated user can submit optional title/company and required JD text (min 20, max 20,000 chars). | Completed (Phase 7) |
| SRS-JD-02 | Extract skills | Deterministic catalogue/alias/boundary matching extracts skills present in text; no paid AI/LLM claim. | Completed (Phase 7) |
| SRS-JD-03 | Required/preferred + unmatched | Extraction distinguishes required/preferred via section-heading heuristic and returns unmatched technical terms for review. | Completed (Phase 7) |
| SRS-JD-04 | Store analysis | JD and analysis snapshot stored with authenticated user ownership and timestamps. | Completed (Phase 7) |
| SRS-JD-05 | Input safety | JD treated as untrusted plain text; validation/auth/CSRF/ownership enforced. | Completed (Phase 7) |

### 2.7 Career Gap Analysis (`[COMPLETED - Phase 7]`)

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-GAP-01 | Compare skills | Extracted JD skills compared against declared user skills, submitted assessment evidence, and GitHub repository technology evidence. | Completed (Phase 7) |
| SRS-GAP-02 | Classify skills | Each extracted skill classified as matched / partial / missing with explanation and evidence source; required/preferred shown separately. | Completed (Phase 7) |
| SRS-GAP-03 | Produce report | Structured report returned/stored with counts, skill results, recommendations, unmatched terms, and limitations. | Completed (Phase 7) |
| SRS-GAP-04 | No false evidence | No proficiency auto-update; GitHub evidence not treated as authorship/proficiency proof; declared skills not treated as independently verified. | Completed (Phase 7) |

### 2.8 Learning Roadmaps

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-ROAD-01 | Generate roadmap | Priorities, milestones, exercises, project suggestions from gaps. | Planned (Phase 9) |
| SRS-ROAD-02 | Track completion | User marks items complete; progress shown from real data. | Planned (Phases 9–10) |

### 2.9 Opportunity Management

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-OPP-01 | Admin manages opportunities | Admin creates/edits/deletes listings; verified server-side. | Planned (Phase 11) |
| SRS-OPP-02 | Users view opportunities | Authenticated users browse active opportunities. | Planned (Phase 11) |

### 2.10 Admin Dashboard

| ID | Requirement | Acceptance Criteria | Status |
|---|---|---|---|
| SRS-ADMIN-01 | Admin access control | Role stored in application `user_roles` table; enforced by backend only. | Planned (Phase 11) |
| SRS-ADMIN-02 | Manage assessments | Admin CRUD for assessments. | Planned (Phase 11) |

---

### 2.8 Admin, Opportunities, and Reports (`[COMPLETED - Phase 8]`)
| ID | Requirement | Status |
|---|---|---|
| SRS-ADM-01 | Admin-only dashboard/stats from real DB records | Completed |
| SRS-ADM-02 | Admin can list users and disable/reactivate accounts safely | Completed |
| SRS-ADM-03 | Admin can manage assessment question bank; no result fabrication | Completed |
| SRS-OPP-01 | Authenticated users browse/search/filter published opportunities | Completed |
| SRS-OPP-02 | Admin CRUD/publish/archive/delete opportunities; URLs validated | Completed |
| SRS-REP-01 | Users submit reports; admin reviews/resolves/dismisses | Completed |

## 3. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| SRS-NF-01 | Performance | Core pages load within 3 seconds on 4G/standard broadband. |
| SRS-NF-02 | Accessibility | WCAG 2.1 AA contrast; keyboard navigation; labels on interactive elements. |
| SRS-NF-03 | Responsiveness | Mobile-first; usable on phones, tablets, desktops. |
| SRS-NF-04 | Security | Env vars for secrets; HTTPS in production; Argon2id hashing; HttpOnly cookies + CSRF; parameterized SQL. |
| SRS-NF-05 | Maintainability | TypeScript strict mode; modular monolith; documented APIs. |
| SRS-NF-06 | Testing | Vitest (frontend), Pytest (backend); coverage for auth, gap analysis, assessments. |
| SRS-NF-07 | Data integrity | User can access only their own private data; enforced by backend ownership checks. |

---

## 4. Data Requirements (Summary)

Application-owned identity in Neon PostgreSQL: `users`, `profiles`, `user_roles`, `refresh_tokens`, `skill_categories`, `skills`, `user_skills`, `github_connections`, `repositories`, `assessment_questions`, `assessment_options`, `assessment_attempts`, `assessment_attempt_questions`, `assessment_attempt_answers`, `job_descriptions`, `gap_analyses`, `roadmaps`, `roadmap_items`, `opportunities`.

Detailed schema is in `docs/DATABASE.md`.

---

## 5. Assumptions and Dependencies

- Users have internet access.
- A Neon PostgreSQL project is provisioned when backend phases begin.
- GitHub OAuth is available and rate limits are respected.
- spaCy English model is installed in the backend environment in Phase 7.
- No external identity provider is used; the application owns user identity.

---

## 6. Approval

This SRS supersedes the previous Supabase-based version. Any deviation requires documented change approval.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)