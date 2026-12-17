from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

RoadmapItemType = Literal["learning", "practice", "project", "verification", "exercise"]
RoadmapPriority = Literal["high", "medium", "low"]


class GenerateRoadmapRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gap_analysis_id: str | None = None


class RoadmapItemUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_completed: bool


class RoadmapItemResponse(BaseModel):
    id: str
    roadmap_id: str
    milestone: str
    title: str
    description: str | None = None
    type: RoadmapItemType
    order_index: int
    is_completed: bool
    completed_at: datetime | None = None
    skill_id: str | None = None
    skill_name: str | None = None
    requirement_type: Literal["required", "preferred"] | None = None
    priority: RoadmapPriority
    why_it_matters: str | None = None
    recommended_action: str | None = None


class RoadmapSummary(BaseModel):
    id: str
    gap_analysis_id: str | None = None
    title: str
    description: str | None = None
    job_title: str | None = None
    company: str | None = None
    created_at: datetime
    updated_at: datetime
    total_items: int
    completed_items: int
    progress_percentage: int


class RoadmapDetail(RoadmapSummary):
    items: list[RoadmapItemResponse] = Field(default_factory=list)


class RoadmapListResponse(BaseModel):
    items: list[RoadmapSummary]
    total: int
