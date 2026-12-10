from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class AdminStatsResponse(BaseModel):
    total_users: int
    active_users: int
    disabled_users: int
    total_skills: int
    total_assessments_taken: int
    total_gap_analyses: int
    total_opportunities: int
    published_opportunities: int
    open_reports: int


class AdminUserResponse(BaseModel):
    id: UUID
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminUserListResponse(BaseModel):
    items: list[AdminUserResponse]
    total: int
    limit: int
    offset: int


class AdminUserUpdateRequest(BaseModel):
    is_active: bool


class AssessmentOptionAdmin(BaseModel):
    id: UUID | None = None
    option_text: str = Field(min_length=1, max_length=500)
    display_order: int = Field(ge=1, le=10)
    is_correct: bool = False


class AssessmentOptionAdminResponse(BaseModel):
    id: UUID
    option_text: str
    display_order: int
    is_correct: bool

    model_config = {"from_attributes": True}


class AssessmentQuestionAdminResponse(BaseModel):
    id: UUID
    skill_id: UUID
    skill_name: str
    question_text: str
    difficulty: str
    explanation: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    options: list[AssessmentOptionAdminResponse]


class AssessmentQuestionListResponse(BaseModel):
    items: list[AssessmentQuestionAdminResponse]
    total: int
    limit: int
    offset: int


class AssessmentQuestionCreateRequest(BaseModel):
    skill_id: UUID
    question_text: str = Field(min_length=5, max_length=2000)
    difficulty: str = Field(pattern="^(beginner|intermediate|advanced)$")
    explanation: str = Field(min_length=1, max_length=2000)
    is_active: bool = True
    options: list[AssessmentOptionAdmin] = Field(min_length=2, max_length=6)


class AssessmentQuestionUpdateRequest(BaseModel):
    question_text: str | None = Field(default=None, min_length=5, max_length=2000)
    difficulty: str | None = Field(default=None, pattern="^(beginner|intermediate|advanced)$")
    explanation: str | None = Field(default=None, min_length=1, max_length=2000)
    is_active: bool | None = None
    options: list[AssessmentOptionAdmin] | None = Field(default=None, min_length=2, max_length=6)
