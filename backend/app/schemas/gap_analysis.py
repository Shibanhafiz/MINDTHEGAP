from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class JobAnalysisCreateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    company: str | None = Field(default=None, max_length=200)
    raw_text: str = Field(min_length=20, max_length=20000)


class ExtractedSkillEvidence(BaseModel):
    skill_id: str
    skill_name: str
    category_name: str | None = None
    requirement_type: Literal["required", "preferred"]
    matched_text: str
    evidence_snippet: str | None = None


class EvidenceItem(BaseModel):
    kind: Literal["declared_skill", "assessment", "github_repository"]
    label: str
    detail: str | None = None


class GapSkillResult(BaseModel):
    skill_id: str
    skill_name: str
    category_name: str | None = None
    requirement_type: Literal["required", "preferred"]
    status: Literal["matched", "partial", "missing"]
    explanation: str
    matched_text: str | None = None
    evidence: list[EvidenceItem] = Field(default_factory=list)
    recommended_action: str | None = None


class RecommendationItem(BaseModel):
    priority: int
    skill_name: str
    requirement_type: Literal["required", "preferred"]
    reason: str
    action: str


class GapAnalysisSummary(BaseModel):
    id: str
    job_description_id: str
    title: str | None = None
    company: str | None = None
    created_at: datetime
    required_skill_count: int
    preferred_skill_count: int
    matched_skill_count: int
    partial_skill_count: int
    missing_skill_count: int


class GapAnalysisDetail(BaseModel):
    id: str
    job_description_id: str
    title: str | None = None
    company: str | None = None
    raw_text: str
    created_at: datetime
    required_skill_count: int
    preferred_skill_count: int
    matched_skill_count: int
    partial_skill_count: int
    missing_skill_count: int
    extracted_required_skills: list[ExtractedSkillEvidence] = Field(default_factory=list)
    extracted_preferred_skills: list[ExtractedSkillEvidence] = Field(default_factory=list)
    unmatched_terms: list[str] = Field(default_factory=list)
    skill_results: list[GapSkillResult] = Field(default_factory=list)
    recommendations: list[RecommendationItem] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
