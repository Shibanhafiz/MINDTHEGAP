from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator


class ProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    full_name: str
    email: str
    institution: str | None = None
    department: str | None = None
    education_level: str | None = None
    current_academic_year: str | None = None
    graduation_year: int | None = None
    bio: str | None = None
    location: str | None = None
    career_interests: str | None = None
    created_at: datetime
    updated_at: datetime


class ProfileUpdate(BaseModel):
    institution: str | None = None
    department: str | None = None
    education_level: str | None = None
    current_academic_year: str | None = None
    graduation_year: int | None = None
    bio: str | None = None
    location: str | None = None
    career_interests: str | None = None

    @field_validator(
        "institution",
        "department",
        "education_level",
        "current_academic_year",
        "bio",
        "location",
        "career_interests",
    )
    @classmethod
    def clean_text(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("graduation_year")
    @classmethod
    def validate_year(cls, value):
        if value is not None and not (1900 <= value <= 2100):
            raise ValueError("Graduation year must be between 1900 and 2100.")
        return value


class MeResponse(BaseModel):
    user: ProfileResponse
