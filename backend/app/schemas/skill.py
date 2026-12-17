from datetime import datetime
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, field_validator

PROFICIENCY_LEVELS = {"beginner", "intermediate", "advanced"}
ACQUISITION_SOURCES = {
    "academic",
    "self_learning",
    "project",
    "internship",
    "certification",
    "other",
}


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None = None


class CatalogueSkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    normalized_name: str
    category_id: str | None = None
    category_name: str | None = None
    description: str | None = None


class CatalogueResponse(BaseModel):
    categories: list[CategoryResponse]
    skills: list[CatalogueSkillResponse]


class SkillCreate(BaseModel):
    # Verification metadata is server-controlled; reject clients trying to set it.
    model_config = ConfigDict(extra="forbid")

    skill_id: str
    proficiency_level: str
    acquisition_source: str
    years_of_experience: float | None = None
    evidence_url: str | None = None
    notes: str | None = None

    @field_validator("skill_id")
    @classmethod
    def validate_skill_id(cls, value):
        if not value.strip():
            raise ValueError("Skill is required.")
        return value.strip()

    @field_validator("proficiency_level")
    @classmethod
    def validate_proficiency(cls, value):
        if value not in PROFICIENCY_LEVELS:
            raise ValueError("Proficiency must be beginner, intermediate, or advanced.")
        return value

    @field_validator("acquisition_source")
    @classmethod
    def validate_acquisition(cls, value):
        if value not in ACQUISITION_SOURCES:
            raise ValueError("Invalid acquisition source.")
        return value

    @field_validator("years_of_experience")
    @classmethod
    def validate_years(cls, value):
        if value is not None and (value < 0 or value > 60):
            raise ValueError("Years of experience must be between 0 and 60.")
        return value

    @field_validator("evidence_url")
    @classmethod
    def validate_url(cls, value):
        if value is None or not value.strip():
            return None
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("Evidence URL must be a valid http or https URL.")
        return value

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value[:1000] or None


class SkillUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    proficiency_level: str | None = None
    acquisition_source: str | None = None
    years_of_experience: float | None = None
    evidence_url: str | None = None
    notes: str | None = None

    @field_validator("proficiency_level")
    @classmethod
    def validate_proficiency(cls, value):
        if value is not None and value not in PROFICIENCY_LEVELS:
            raise ValueError("Proficiency must be beginner, intermediate, or advanced.")
        return value

    @field_validator("acquisition_source")
    @classmethod
    def validate_acquisition(cls, value):
        if value is not None and value not in ACQUISITION_SOURCES:
            raise ValueError("Invalid acquisition source.")
        return value

    @field_validator("years_of_experience")
    @classmethod
    def validate_years(cls, value):
        if value is not None and (value < 0 or value > 60):
            raise ValueError("Years of experience must be between 0 and 60.")
        return value

    @field_validator("evidence_url")
    @classmethod
    def validate_url(cls, value):
        if value is None or not value.strip():
            return None
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("Evidence URL must be a valid http or https URL.")
        return value

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value[:1000] or None


class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    skill_id: str
    skill_name: str
    category_name: str | None = None
    proficiency_level: str
    acquisition_source: str
    years_of_experience: float | None = None
    evidence_url: str | None = None
    notes: str | None = None
    evidence_type: str | None = None
    source: str | None = None
    confidence: int | None = None
    verified: bool = False
    created_at: datetime
    updated_at: datetime


class SkillSummary(BaseModel):
    total: int
    beginner: int
    intermediate: int
    advanced: int
    by_category: dict[str, int]
