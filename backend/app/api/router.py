from fastapi import APIRouter

from app.api.routes.assessments import router as assessments_router
from app.api.routes.auth import router as auth_router
from app.api.routes.gap_analysis import router as gap_analysis_router
from app.api.routes.github import router as github_router
from app.api.routes.admin import router as admin_router
from app.api.routes.reports import router as reports_router
from app.api.routes.opportunities import router as opportunities_router
from app.api.routes.health import router as health_router
from app.api.routes.profiles import router as profiles_router
from app.api.routes.roadmaps import router as roadmaps_router
from app.api.routes.skills import router as skills_router
from app.api.routes.resumes import router as resumes_router

api_router = APIRouter()

api_router.include_router(health_router, prefix="/health", tags=["health"])
api_router.include_router(auth_router, prefix="/auth")
api_router.include_router(profiles_router, prefix="/profiles")
api_router.include_router(skills_router, prefix="/skills")
api_router.include_router(assessments_router, prefix="/assessments")
api_router.include_router(github_router, prefix="/github")
api_router.include_router(gap_analysis_router, prefix="/gap-analysis")
api_router.include_router(admin_router, prefix="/admin")
api_router.include_router(reports_router, prefix="/reports")
api_router.include_router(opportunities_router, prefix="/opportunities")
api_router.include_router(roadmaps_router)
api_router.include_router(resumes_router, prefix="/resumes")
from app.api.routes.resume_analyses import router as resume_analyses_router
from app.api.routes.resume_rewrites import router as resume_rewrites_router
from app.api.routes.resume_versions import router as resume_versions_router
from app.api.routes.resume_export import (
    export_alias_router as resume_export_alias_router,
    preview_router as resume_preview_router,
    router as resume_export_router,
)

api_router.include_router(resume_analyses_router, prefix="/resume-analyses")
api_router.include_router(resume_rewrites_router, prefix="/resume-rewrites")
api_router.include_router(resume_versions_router, prefix="/resume-versions")
api_router.include_router(resume_export_router, prefix="/resume-export")
api_router.include_router(resume_preview_router, prefix="/resume-preview")
api_router.include_router(resume_export_alias_router)
