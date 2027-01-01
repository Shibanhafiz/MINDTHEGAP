import json
import uuid
from datetime import datetime
from typing import Optional, List, Literal

from typing import Any
from pydantic import BaseModel, Field, field_validator


RewriteSection = Literal[
    "professional_summary",
    "work_experience",
    "project_descriptions",
    "skills",
    "achievements",
    "certifications_education",
]


class ResumeRewriteCreate(BaseModel):
    """Input for creating a new resume rewrite.

    - resume_id: Resume to rewrite.
    - job_description_id: Optional existing job description, or paste new text.
    - section: Which resume section to rewrite.
    - analysis_id: Optional existing analysis ID to base the rewrite on.
    """
    resume_id: uuid.UUID = Field(..., description="Resume to rewrite")
    job_description_id: Optional[uuid.UUID] = Field(
        default=None, description="Existing job description, or paste new text"
    )
    section: RewriteSection = Field(
        ...,
        description="Which resume section to rewrite",
    )
    analysis_id: Optional[uuid.UUID] = Field(
        default=None, description="Optional existing analysis to base rewrite on"
    )


class ResumeRewriteResponse(BaseModel):
    """Resume rewrite result returned to the frontend."""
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
    section: str
    original_content: str
    rewritten_content: str
    job_title: Optional[str] = Field(
        default=None, description="Target job title"
    )
    compatibility_score: Optional[float] = Field(
        default=None, description="Job Compatibility Score (0-100)"
    )
    generation_metadata: dict = Field(
        default_factory=dict,
        description="Generation metadata (provider, model, prompt info)",
    )
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @field_validator("generation_metadata", mode="before")
    @classmethod
    def _parse_generation_metadata(cls, value: Any) -> Any:
        if value is None:
            return {}
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
            except (json.JSONDecodeError, TypeError):
                return {}
            return parsed if isinstance(parsed, dict) else {}
        return value


class ResumeRewriteList(BaseModel):
    """Summary list for the rewrites history view."""
    id: str
    section: str
    title: str
    created_at: datetime

    model_config = {"from_attributes": True}