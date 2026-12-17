from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, field_validator

OPPORTUNITY_TYPES = (
    "internship",
    "job",
    "entry_level",
    "student_program",
    "hackathon",
    "competition",
    "training",
)
EXPERIENCE_LEVELS = ("entry", "junior", "mid", "senior", "any")
WORK_MODES = ("remote", "hybrid", "onsite")

OPPORTUNITY_TYPE_PATTERN = "^(" + "|".join(OPPORTUNITY_TYPES) + ")$"
EXPERIENCE_LEVEL_PATTERN = "^(" + "|".join(EXPERIENCE_LEVELS) + ")$"
WORK_MODE_PATTERN = "^(" + "|".join(WORK_MODES) + ")$"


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


def _clean_optional_text(v):
    if v is None:
        return None
    cleaned = v.strip()
    return cleaned or None


def _validate_application_url(v, *, allow_empty: bool = False):
    if v is None:
        return None
    v = v.strip()
    if not v:
        return "" if allow_empty else None
    HttpUrl(v)
    if not (v.startswith("http://") or v.startswith("https://")):
        raise ValueError("Application URL must start with http:// or https://")
    return v


class OpportunityBase(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    company: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    opportunity_type: str = Field(pattern=OPPORTUNITY_TYPE_PATTERN)
    experience_level: str | None = Field(default=None, pattern=EXPERIENCE_LEVEL_PATTERN)
    work_mode: str | None = Field(default=None, pattern=WORK_MODE_PATTERN)
    eligibility: str | None = Field(default=None, max_length=1000)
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

    @field_validator("eligibility", "work_mode", "experience_level", "location")
    @classmethod
    def clean_text(cls, v):
        return _clean_optional_text(v)

    @field_validator("application_url")
    @classmethod
    def validate_url(cls, v):
        return _validate_application_url(v)


class OpportunityCreateRequest(OpportunityBase):
    pass


class OpportunityUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    company: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    opportunity_type: str | None = Field(default=None, pattern=OPPORTUNITY_TYPE_PATTERN)
    experience_level: str | None = Field(default=None, pattern=EXPERIENCE_LEVEL_PATTERN)
    work_mode: str | None = Field(default=None, pattern=WORK_MODE_PATTERN)
    eligibility: str | None = Field(default=None, max_length=1000)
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

    @field_validator("eligibility", "work_mode", "experience_level", "location")
    @classmethod
    def clean_text(cls, v):
        return _clean_optional_text(v)

    @field_validator("application_url")
    @classmethod
    def validate_url(cls, v):
        return _validate_application_url(v, allow_empty=True)


EvidenceKind = Literal["assessment_verified", "declared", "github_detected"]
RelevanceLevel = Literal["strong", "moderate", "limited", "unscored"]


class MatchedSkill(BaseModel):
    skill_name: str
    evidence: list[EvidenceKind]


class OpportunityRelevance(BaseModel):
    level: RelevanceLevel
    match_score: int | None = None
    matched_required: list[MatchedSkill] = Field(default_factory=list)
    missing_required: list[str] = Field(default_factory=list)
    matched_preferred: list[MatchedSkill] = Field(default_factory=list)
    missing_preferred: list[str] = Field(default_factory=list)
    summary: str


class OpportunityResponse(BaseModel):
    id: UUID
    title: str
    company: str
    description: str | None
    opportunity_type: str
    experience_level: str | None
    work_mode: str | None = None
    eligibility: str | None = None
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
    relevance: OpportunityRelevance | None = None

    model_config = {"from_attributes": True}


class OpportunityListResponse(BaseModel):
    items: list[OpportunityResponse]
    total: int
    limit: int
    offset: int
