from datetime import datetime
import json
from typing import Any, Optional
import uuid

from pydantic import BaseModel, Field, field_validator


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

    @field_validator("id", "user_id", "resume_id", "job_description_id", mode="before")
    @classmethod
    def _coerce_uuid_str(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value)
    title: Optional[str] = None
    compatibility_score: Optional[float] = Field(
        default=None, description="Job Compatibility Score (0-100)"
    )
    score_breakdown: Optional[dict] = Field(
        default=None, description="Breakdown of contributing factors"
    )
    skill_matches: dict = Field(default_factory=dict)
    keyword_analysis: dict = Field(default_factory=dict)
    resume_strengths: list[str] = Field(default_factory=list)
    improvement_recommendations: list[dict[str, Any]] = Field(default_factory=list)
    analysis_metadata: dict = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @field_validator("score_breakdown", "skill_matches", "keyword_analysis", "analysis_metadata", mode="before")
    @classmethod
    def _parse_json_object(cls, value: Any) -> Any:
        if value is None:
            return {} if cls is not None else value
        if isinstance(value, str):
            try:
                return json.loads(value)
            except json.JSONDecodeError:
                return {}
        return value

    @field_validator("resume_strengths", mode="before")
    @classmethod
    def _parse_json_list(cls, value: Any) -> Any:
        if value is None:
            return []
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
            except json.JSONDecodeError:
                return []
            return parsed if isinstance(parsed, list) else []
        return value

    @field_validator("improvement_recommendations", mode="before")
    @classmethod
    def _parse_json_recs(cls, value: Any) -> Any:
        if value is None:
            return []
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
            except json.JSONDecodeError:
                return []
            return parsed if isinstance(parsed, list) else []
        return value


class ResumeAnalysisList(BaseModel):
    """Summary list for the analysis history view."""
    id: str
    title: str
    compatibility_score: Optional[float] = None
    created_at: datetime

    model_config = {"from_attributes": True}