from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ReportCreateRequest(BaseModel):
    target_type: str = Field(pattern="^(opportunity|user|assessment_question|platform)$")
    target_id: UUID | None = None
    reason: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=2000)


class ReportResponse(BaseModel):
    id: UUID
    reporter_user_id: UUID
    target_type: str
    target_id: UUID | None
    reason: str
    description: str
    status: str
    resolution_note: str | None
    resolved_by: UUID | None
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ReportListResponse(BaseModel):
    items: list[ReportResponse]
    total: int
    limit: int
    offset: int


class ReportUpdateRequest(BaseModel):
    status: str = Field(pattern="^(open|under_review|resolved|dismissed)$")
    resolution_note: str | None = Field(default=None, max_length=2000)
