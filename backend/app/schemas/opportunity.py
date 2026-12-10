from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, field_validator


def _clean_skill_list(v):
    if v is None:
        return None
    cleaned = []
    seen = set()
    for item in v:
        if not isinstance(item, str):
            continue
        name = " ".join(item.split()).strip()
        if not name:
            continue
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(name)
    return cleaned


class OpportunityBase(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    company: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    opportunity_type: str = Field(pattern="^(internship|job|entry_level)$")
    experience_level: str | None = Field(default=None, pattern="^(entry|junior|mid|senior|any)$")
    location: str | None = Field(default=None, max_length=200)
    skills_required: list[str] | None = None
    preferred_skills: list[str] | None = None
    application_url: str | None = Field(default=None, max_length=500)
    application_deadline: datetime | None = None
    is_published: bool = False
    is_active: bool = True

    @field_validator("skills_required", "preferred_skills")
    @classmethod
    def clean_skills(cls, v):
        return _clean_skill_list(v)

    @field_validator("application_url")
    @classmethod
    def validate_url(cls, v):
        if v is None or not v.strip():
            return None
        v = v.strip()
        # validate http/https
        HttpUrl(v)
        if not (v.startswith("http://") or v.startswith("https://")):
            raise ValueError("Application URL must start with http:// or https://")
        return v


class OpportunityCreateRequest(OpportunityBase):
    pass


class OpportunityUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    company: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    opportunity_type: str | None = Field(default=None, pattern="^(internship|job|entry_level)$")
    experience_level: str | None = Field(default=None, pattern="^(entry|junior|mid|senior|any)$")
    location: str | None = Field(default=None, max_length=200)
    skills_required: list[str] | None = None
    preferred_skills: list[str] | None = None
    application_url: str | None = Field(default=None, max_length=500)
    application_deadline: datetime | None = None
    is_published: bool | None = None
    is_active: bool | None = None

    @field_validator("skills_required", "preferred_skills")
    @classmethod
    def clean_skills(cls, v):
        return _clean_skill_list(v)

    @field_validator("application_url")
    @classmethod
    def validate_url(cls, v):
        if v is None:
            return None
        v = v.strip()
        if not v:
            return ""
        HttpUrl(v)
        if not (v.startswith("http://") or v.startswith("https://")):
            raise ValueError("Application URL must start with http:// or https://")
        return v


class OpportunityResponse(BaseModel):
    id: UUID
    title: str
    company: str
    description: str | None
    opportunity_type: str
    experience_level: str | None
    location: str | None
    skills_required: list[str] | None
    preferred_skills: list[str] | None
    application_url: str | None
    application_deadline: datetime | None
    is_published: bool
    is_active: bool
    created_by: UUID
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class OpportunityListResponse(BaseModel):
    items: list[OpportunityResponse]
    total: int
    limit: int
    offset: int
