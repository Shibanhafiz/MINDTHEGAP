# Product Requirements Document (PRD)

## Project: Mind the Gap AI

**Version:** 2.0  
**Status:** Approved — simplified architecture  
**Owner:** Project Team

---

## 1. Overview

### Product Name
Mind the Gap AI

### Product Title
An AI-Powered Skill Assessment and Career Gap Analysis Platform for Improving Youth Employability.

### Problem Statement
Students and job seekers often do not know:
- Which technical skills they actually possess.
- Whether their skills match employer requirements.
- Which skills they need to improve.
- How to demonstrate their practical abilities.
- What they should learn next.

This gap between education and employability leads to underemployment, missed internship and placement opportunities, and wasted learning effort.

### Proposed Solution
A web platform that combines GitHub repository analysis, practical skill assessments, job-description analysis, skill-gap identification, and personalized learning roadmaps to help users understand their skill profile and close gaps toward job readiness.

### Target Users
1. College students looking for internships and placements.
2. Local youth and job seekers looking to improve their technical skills.

### Key Value Proposition
Help users understand their actual skill level, identify gaps against real job requirements, and follow a personalized roadmap to improve employability — without guaranteeing employment or certification.

### Project Fit
Suitable for a VTU third-semester Community/Societal Project, college demonstrations, an internship portfolio, and a potential future startup — without enterprise overengineering.

---

## 2. Goals and Objectives

### Primary Goals
1. Enable users to assess and document their technical skills.
2. Connect GitHub accounts to analyze repositories as skill evidence.
3. Allow users to paste job descriptions and compare requirements against their skills.
4. Generate personalized learning roadmaps based on identified gaps.
5. Track learning progress over time.

### Success Metrics
- Users can register, log in, and complete onboarding and profile creation.
- Users can connect a GitHub account and select repositories for analysis.
- Users can complete at least one skill assessment (MCQ or coding).
- Users can submit a job description and receive a gap analysis report.
- Users can create and track a learning roadmap.
- Users without GitHub accounts can still use profiles, assessments, and career analysis.

---

## 3. Non-Goals (Explicitly Out of Scope)
- Guaranteeing employment, internships, professional certification, or placement.
- Claiming that repository activity alone proves skill proficiency.
- Inventing job requirements not present in user-submitted job descriptions.
- Microservices, Kubernetes, Clerk, Supabase, Firebase, or mandatory paid AI APIs.
- Training large language models from scratch.
- Fabricating data, fake charts, or non-functional buttons.

---

## 4. Target Platform
Web application (desktop and mobile responsive). Light theme, clean editorial visual style.

---

## 5. Application Modules

| Module | Description | Status |
|---|---|---|
| Authentication & Onboarding | Registration, login, logout, protected routes, onboarding. | `[COMPLETED]` auth (Phase 3); onboarding pending |
| User Profiles | Student/job seeker profiles with personal and academic details. | `[COMPLETED]` (Phase 3) |
| Skill Management | Add, edit, remove technical skills; distinguish verified vs detected skills. | `[COMPLETED]` (Phase 4) |
| GitHub Integration | Submit public GitHub repo URL, retrieve metadata/languages/manifests, detect technologies as evidence. | Completed (Phase 6, public repos only; no OAuth/private repos) |
| Skill Evidence Dashboard | View repository-detected skill evidence with confidence/source/warnings; assessment evidence remains separate. | Completed for repository evidence (Phase 6) |
| Practical Assessments | MCQs and programming challenges with test-case evaluation. | MCQ assessments `[COMPLETED]` (Phase 5); coding challenges deferred |
| Job-Description Analysis | Paste JD, deterministic catalogue extraction, compare against user skills. | `[COMPLETED]` (Phase 7) |
| Career Gap Analysis | Classify skills as matched, partial, or missing with evidence from real records. | `[COMPLETED]` (Phase 7) |
| Learning Roadmaps | Priorities, milestones, exercises, project suggestions, progress tracking. | Planned (Phases 9–10) |
| Opportunity Management | Admin-managed internship/job listings, publish/archive, reports. | `[COMPLETED]` (Phase 8) |
| Admin Dashboard | Access control, assessment management, opportunity management. | `[COMPLETED]` (Phase 8) |

`[VERIFIED]` Currently implemented: frontend foundation (Phase 1), Neon/SQLAlchemy/Alembic backend foundation (Phase 2), authentication and profiles (Phase 3), skills management (Phase 4), MCQ skill assessments (Phase 5), GitHub public-repo analysis (Phase 6), deterministic JD analysis and evidence-based gap reporting (Phase 7), and admin dashboard/opportunities/reports (Phase 8). Learning roadmaps and dashboard/progress tracking remain planned.

---

## 6. Functional Requirements

### 6.1 Authentication and User Onboarding
- FR-01: Users can register with full name, email, and password.
- FR-02: Users can log in and log out.
- FR-03: Protected routes require authentication.
- FR-04: New users complete onboarding (role, education level, interests).
- FR-05: Authentication is managed by FastAPI: Argon2id password hashing, signed JWT access tokens, HttpOnly cookies, refresh-token rotation, and CSRF protection. No secrets are exposed in frontend code.

### 6.2 Profiles and Skills
- FR-06: Users can create and edit their profile.
- FR-07: Users can add, edit, and remove technical skills.
- FR-08: Skills are tagged as either "assessment-verified" or "repository-detected".
- FR-09: Users without GitHub accounts can use profiles, assessments, and career analysis.

### 6.3 GitHub Integration (`[COMPLETED - limited]` Phase 6)
- FR-10 `[PLANNED]`: Users can connect a GitHub account securely (OAuth/private repos not implemented).
- FR-10a `[COMPLETED]`: Users can submit a public GitHub repository URL for analysis.
- FR-10b `[COMPLETED]`: System validates URL strictly and uses fixed GitHub API endpoints only.
- FR-10c `[COMPLETED]`: System retrieves public metadata/languages/relevant files/manifests/README and stores analysis history.
- FR-10d `[COMPLETED]`: System shows detected technologies, evidence, confidence, and limitations; no proficiency/authorship claims.
- FR-11: Users can select which repositories to analyze.
- FR-12: System retrieves repository metadata (languages, stars, forks, description, last updated).
- FR-13: System identifies programming languages and technologies from repository evidence.
- FR-14: System does not claim repository activity alone proves skill proficiency.

### 6.4 Skill Assessments
- FR-15: Assessments support multiple-choice questions (MCQs) with four options and exactly one correct answer.
- FR-16: Assessments support programming challenges where feasible.
- FR-17: System evaluates answers and coding submissions using defined rules and test cases.
- FR-18: Assessment results are stored and linked to the user.
- FR-19: Passing an assessment marks the skill as "assessment-verified". Phase 5 shows the latest result on the skill without changing saved proficiency.

### 6.5 Job Description Analysis and Career Gap Analysis (`[COMPLETED - Phase 7]`)
- FR-20: Authenticated users can submit job title/company (optional) and paste a job description (validated min/max length). `[COMPLETED]`
- FR-21: System deterministically extracts technical skills from submitted text using the existing skill catalogue/aliases and boundary-aware matching (no paid AI API, no advanced NLP/LLM claim). `[COMPLETED]`
- FR-22: System compares extracted skills against actual stored evidence: declared user skills, submitted assessment attempts, and GitHub repository technology detections. `[COMPLETED]`
- FR-23: Each skill is classified as matched, partial, or missing with explanation and evidence source. Required/preferred is shown separately using a heuristic section-heading classifier. `[COMPLETED]`
- FR-24: System provides a gap report with per-skill explanations, prioritized recommendations, unmatched technical terms, and limitations. `[COMPLETED]`
- FR-25: Users can list, open, and delete their own saved analyses (owner-only). `[COMPLETED]`
- FR-26: Phase 7 does not auto-modify user skill proficiency or assessment records. `[COMPLETED]`

### 6.6 Learning Roadmaps
- FR-26: System recommends learning priorities based on identified gaps.
- FR-27: Roadmaps include milestones, practical exercises, and project suggestions.
- FR-28: Users can track completion of roadmap items.

### 6.7 Admin, opportunities, and reports (`[COMPLETED - Phase 8]`)
- FR-29: Admin access is enforced by trusted server-side role checks; ordinary users are denied.
- FR-30: Admin can create/edit/activate/deactivate assessment questions (attempts/results are never modified).
- FR-31: Admin can create, edit, publish/unpublish, archive and delete opportunities (internships/jobs).
- FR-32: Authenticated users can browse, search and filter available opportunities.
- FR-33: Users can submit reports; admins can review and resolve/dismiss them with a note.
- Admin dashboard with live platform stats.
- Admin user management (view, disable/reactivate) with safe restrictions.
- Admin assessment question-bank management (create/update/activate/deactivate; no attempt/result mutation).
- Opportunities browsing (search/filter/detail) and admin CRUD/publish/archive/delete.
- User reporting and admin moderation workflow.

## 7. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | Core pages load within 3 seconds on standard broadband. |
| Accessibility | WCAG 2.1 AA contrast ratios; keyboard navigable. |
| Responsiveness | Mobile-first; works on phones, tablets, and desktops. |
| Security | No secrets in frontend; HTTPS in production; parameterized DB access; validated inputs. |
| Maintainability | Simple modular monolith; TypeScript types; documented code. |
| Testing | Vitest (frontend), Pytest (backend); meaningful unit and integration tests. |

---

## 8. Constraints
- Free and open-source tools wherever possible.
- No unnecessary frameworks, paid APIs, microservices, or complicated infrastructure.
- Must run locally with clear instructions.
- Environment variables for all secrets and configuration.

---

## 9. Out of Scope for MVP
- Real-time chat or collaboration.
- Payment processing.
- Email notifications beyond authentication flows.
- Mobile native apps.

---

## 10. Approval
This PRD is the source of truth for product requirements. Architecture and database details are in `docs/ARCHITECTURE.md` and `docs/DATABASE.md`.

**Prepared by:** Project Team  
**Date:** Phase 0 — Documentation revision (simplified architecture)
