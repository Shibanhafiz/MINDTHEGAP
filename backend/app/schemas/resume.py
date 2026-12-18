from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class ResumeStructuredData(BaseModel):
    """Automatically extracted structured information from a resume."""

    full_name: Optional[str] = Field(default=None, description="Full name")
    email: Optional[str] = Field(default=None, description="Email address")
    phone: Optional[str] = Field(default=None, description="Phone number")
    professional_summary: Optional[str] = Field(
        default=None, description="Professional summary or profile"
    )
    education: Optional[list[str]] = Field(
        default=None, description="Education entries"
    )
    skills: Optional[list[str]] = Field(
        default=None, description="Detected skills"
    )
    projects: Optional[list[str]] = Field(
        default=None, description="Project entries"
    )
    work_experience: Optional[list[str]] = Field(
        default=None, description="Work experience entries"
    )
    certifications: Optional[list[str]] = Field(
        default=None, description="Certifications"
    )
    achievements: Optional[list[str]] = Field(
        default=None, description="Achievements"
    )


class ResumeResponse(BaseModel):
    """Resume metadata returned to the frontend."""

    id: str
    user_id: str
    original_filename: str
    display_name: str
    file_type: str
    file_size: int
    extracted_text: Optional[str] = Field(None, description="Full extracted text")
    structured_data: Optional[ResumeStructuredData] = Field(
        default=None, description="Automatically extracted structured data"
    )
    processing_status: str
    processing_error: Optional[str] = Field(
        default=None, description="Safe user-facing error only"
    )
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ResumeCreate(BaseModel):
    """Input for resume creation (used internally)."""

    original_filename: str
    display_name: str
    file_type: str
    file_size: int
    extracted_text: str
    structured_data: dict


class ResumeUpdate(BaseModel):
    """Input for resume rename."""

    display_name: str = Field(..., min_length=1, description="New display name")

