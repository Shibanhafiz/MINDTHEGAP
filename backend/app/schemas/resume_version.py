from datetime import datetime
from typing import Optional, List

from typing import Any
from pydantic import BaseModel, Field, field_validator


class ResumeVersionCreate(BaseModel):
    """Input for creating a new resume version."""

    resume_id: str = Field(..., description="Resume ID this version belongs to")
    name: str = Field(..., description="User-friendly version name")
    description: Optional[str] = Field(
        default=None, description="Optional version description"
    )
    content: str = Field(..., description="The edited resume content")
    template: Optional[str] = Field(
        default=None, description="Template used (professional, modern, minimal)"
    )
    version_number: int = Field(
        default=1, ge=1, description="Version number for ordering"
    )
    is_default: bool = Field(
        default=False, description="Whether this is the default version"
    )

    @field_validator("resume_id", mode="before")
    @classmethod
    def _coerce_resume_id(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value)


class ResumeVersionResponse(BaseModel):
    """Resume version response returned to the frontend."""
    id: str
    user_id: str
    resume_id: str

    @field_validator("id", "user_id", "resume_id", mode="before")
    @classmethod
    def _coerce_uuid_str(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value)
    name: str
    description: Optional[str]
    content: str
    template: Optional[str]
    version_number: int
    is_default: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ResumeVersionListItem(BaseModel):
    """Summary list item for version history view."""

    id: str

    @field_validator("id", mode="before")
    @classmethod
    def _coerce_uuid_str(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value)
    name: str
    version_number: int
    template: Optional[str]
    is_default: bool
    created_at: datetime
    resume_name: str

    model_config = {"from_attributes": True}


class ResumeVersionListResponse(BaseModel):
    """List response for resume versions."""

    data: List[ResumeVersionListItem]