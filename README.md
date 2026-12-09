<div align="center">

# Mind the Gap AI

**An AI-powered skill assessment and career gap analysis platform.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-frontend-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon%20PostgreSQL-database-4169E1?logo=postgresql&logoColor=white)
![Status](https://img.shields.io/badge/status-under%20development-yellow)

[About](#about-the-project) •
[Planned Features](#planned-features) •
[Technology Stack](#technology-stack) •
[Architecture](#system-architecture) •
[Getting Started](#getting-started) •
[Development Status](#development-status) •
[License](#license)

</div>

---

## Overview

Mind the Gap AI is a career-readiness platform designed to help college students and job seekers identify skill gaps, evaluate their technical abilities, and build personalized learning roadmaps based on their career goals. It aims to bridge the gap between what candidates currently know and what employers expect from them.

> **This project is under active development.** Most functionality described below is planned rather than implemented — see [Development Status](#development-status) for exactly what exists today.

## About the Project

Many students and entry-level job seekers struggle to understand whether their skills match industry requirements. They often lack a clear way to evaluate their abilities, identify missing competencies, and decide what to learn next.

Mind the Gap AI addresses this by bringing skill assessment, technical evidence analysis, job requirement analysis, and personalized learning recommendations into one platform. It's being developed as a VTU Community/Societal Project, with a focus on improving youth employability through accessible technology.

### Key Objectives

- Help students understand their current technical skill levels.
- Identify skill gaps based on career goals and job requirements.
- Evaluate technical knowledge through practical assessments.
- Analyze GitHub repositories as supporting evidence of technical experience.
- Generate personalized learning roadmaps.
- Support students and entry-level job seekers in becoming more career-ready.

## Planned Features

> Items below describe the full platform vision. Implemented modules are marked; see [Development Status](#development-status) for current progress.

1. **Skill Assessment** — evaluate users' technical knowledge through structured assessments and controlled questions. *Implemented for MCQ assessments (Phase 5).*
2. **GitHub Profile Analysis** — analyze public GitHub repositories to identify relevant technologies and project evidence.
3. **Job Description Analysis** — extract required technical skills and competencies from job descriptions.
4. **Skill Gap Analysis** — compare a user's demonstrated skills with the requirements of a selected role.
5. **Personalized Learning Roadmap** — recommend learning topics and practical steps to improve career readiness.
6. **Career Dashboard** — a centralized view of assessments, skill progress, identified gaps, and learning recommendations.

## Technology Stack

**Frontend**
- React 19
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Radix UI

**Backend**
- Python
- FastAPI
- Pydantic

**Database**
- Neon PostgreSQL
- SQLAlchemy 2.x
- Alembic
- psycopg 3

**Authentication and Security**
- FastAPI-managed authentication
- Argon2id password hashing
- JWT-based sessions
- Secure cookies
- Refresh token rotation
- CSRF protection

**AI and NLP**
- spaCy
- Scikit-learn
- Rule-based skill extraction
- GitHub REST API

## System Architecture

The project follows a modular monolithic architecture, chosen to keep development manageable, maintainable, and suitable for future expansion.

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[FastAPI Backend]

    C --> D[Authentication Module]
    C --> E[Skill Assessment Module]
    C --> F[GitHub Analysis Module]
    C --> G[Job Description Analysis]
    C --> H[Career Gap Analysis]

    E --> I[NLP Processing]
    F --> I
    G --> I
    I --> J[Personalized Recommendations]

    C --> K[SQLAlchemy ORM]
    K --> L[(Neon PostgreSQL)]
```

> This diagram reflects the intended architecture as designed; several of these modules (Skill Assessment, GitHub Analysis, Job Description Analysis, Career Gap Analysis, NLP Processing, database integration) are not yet implemented — see [Development Status](#development-status).

## Project Structure

The intended project structure:

```text
MINDTHEGAP/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── pages/
│   │   └── ...
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── ...
│   ├── alembic/
│   └── requirements.txt
│
├── docs/
│   ├── PRD.md
│   ├── SRS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   └── IMPLEMENTATION_PLAN.md
│
└── README.md
```

This structure may evolve as implementation progresses.

## Getting Started

### Prerequisites

- Node.js and npm
- Python (a version supported by the backend dependencies)
- Git
- A Neon PostgreSQL account

### 1. Clone the repository

```bash
git clone https://github.com/Shibanhafiz/MINDTHEGAP.git
cd MINDTHEGAP
```

### 2. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

The Vite development server will display the local URL in your terminal.

### 3. Backend setup

In another terminal:

```bash
cd backend
```

Create and activate a virtual environment (Windows PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI development server once backend configuration is ready:

```bash
uvicorn app.main:app --reload
```

API documentation will be available at `http://127.0.0.1:8000/docs`.

### 4. Environment configuration

Create the required backend environment file from the project's environment example, then configure the database connection and application secrets using environment variables.

**Important:** never commit `.env` files, database connection strings, API keys, JWT secrets, or other credentials to GitHub.

## Development Status

*Project is under active development.*

- [x] Project concept and requirements
- [x] Software requirements documentation
- [x] System architecture planning
- [x] Frontend foundation
- [x] Frontend API integration foundation
- [x] Neon PostgreSQL integration
- [x] SQLAlchemy models and Alembic migrations
- [x] Backend authentication
- [x] Skills management
- [x] Skill assessment module (MCQ)
- [x] GitHub repository analysis (Phase 6)
- [x] Job description skill extraction (Phase 7, deterministic catalogue-based)
- [x] Skill gap analysis (Phase 7, evidence-based)
- [ ] Personalized learning roadmap
- [ ] End-to-end testing
- [ ] Deployment

## Societal Impact

Mind the Gap AI aims to contribute to youth employability by making career preparation more structured and accessible, by:

- Helping students recognize their strengths and weaknesses.
- Encouraging practical skill development.
- Making industry skill expectations easier to understand.
- Supporting informed career preparation.
- Promoting continuous learning and self-improvement.

## Future Scope

- Support additional career domains and technical roles.
- Improve skill evaluation using more advanced NLP techniques.
- Introduce project-based skill verification.
- Provide more detailed career recommendations.
- Expand learning resources and assessment coverage.

## Project Information

| | |
|---|---|
| **Project Name** | Mind the Gap AI |
| **Project Type** | VTU Community/Societal Project |
| **Domain** | Artificial Intelligence and Machine Learning |
| **Development Approach** | Full-Stack Web Application |
| **Status** | Under Development |
| **Repository** | [Shibanhafiz/MINDTHEGAP](https://github.com/Shibanhafiz/MINDTHEGAP) |

## License

A license has not yet been selected for this project. All rights are reserved by the project author unless a license is added.

## Limitations

- This README documents a project still in early development — most modules in the architecture diagram and most "Planned Features" are **not yet implemented**; only the checked items in [Development Status](#development-status) currently exist.
- No API endpoints are documented here because none were described as implemented in the available source material (FastAPI's `/docs` will reflect whatever exists once the backend is running).
- No data model/ER diagram is included, since the database layer (SQLAlchemy models, Alembic migrations) is explicitly listed as not yet built.
- No screenshots/UI preview were available at generation time.
- No CI/build configuration was mentioned, so no build badge is included.
