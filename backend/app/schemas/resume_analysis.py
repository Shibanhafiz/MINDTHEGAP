from datetime import datetime
from typing import Optional
import uuid

from pydantic import BaseModel, Field


class ResumeAnalysisCreate(BaseModel):
    """Input for creating a new resume analysis."""
    resume_id: uuid.UUID = Field(..., description="Resume to analyze")
    job_description_id: Optional[uuid.UUID] = Field(
        default=None, description="Existing job description, or paste new text"
    )
    title: str = Field(
        default="Resume Analysis",
        description="Optional title for the analysis",
    )


class ResumeAnalysisResponse(BaseModel):
    """Resume analysis result returned to the frontend."""
    id: str
    user_id: str
    resume_id: str
    job_description_id: Optional[str] = Field(
        default=None, description="Job description ID, if any"
    )
    title: str
    compatibility_score: Optional[float] = Field(
        default=None, description="Job Compatibility Score (0-100)"
    )
    score_breakdown: Optional[dict] = Field(
        default=None, description="Breakdown of contributing factors"
    )
    skill_matches: dict  # {"matched": [...], "partial": [...], "missing": [...]}
    keyword_analysis: dict  # {"found": [...], "missing": [...], "coverage_percentage": float}
    resume_strengths: list[str]
    improvement_recommendations: list[dict[str, object]]
    analysis_metadata: dict
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ResumeAnalysisList(BaseModel):
    """Summary list for the analysis history view."""
    id: str
    title: str
    compatibility_score: Optional[float] = None
    created_at: datetime

    model_config = {"from_attributes": True}