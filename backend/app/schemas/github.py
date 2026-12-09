from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class RepositoryAnalyzeRequest(BaseModel):
    repository_url: str = Field(min_length=1, max_length=500)


class LanguageStat(BaseModel):
    language_name: str
    bytes_count: int
    percentage: float


class TechnologyEvidence(BaseModel):
    technology_name: str
    skill_id: str | None = None
    skill_name: str | None = None
    detection_source: str
    evidence_description: str | None = None
    confidence_level: str


class RepositoryFileEvidence(BaseModel):
    file_path: str
    file_type: str
    evidence_category: str


class RepositorySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    github_owner: str
    repository_name: str
    repository_url: str
    description: str | None = None
    primary_language: str | None = None
    stars_count: int | None = None
    forks_count: int | None = None
    open_issues_count: int | None = None
    repository_size: int | None = None
    default_branch: str
    visibility: str
    last_analyzed_at: datetime | None = None
    analysis_status: str | None = None
    detected_technologies_count: int = 0
    updated_at: datetime


class AnalysisHistoryItem(BaseModel):
    id: str
    status: str
    analyzed_at: datetime
    completed_at: datetime | None = None
    summary: str | None = None


class AnalysisDetail(BaseModel):
    id: str
    repository: RepositorySummary
    status: str
    analyzed_at: datetime
    completed_at: datetime | None = None
    summary: str | None = None
    readme_summary: str | None = None
    languages: list[LanguageStat] = Field(default_factory=list)
    technologies: list[TechnologyEvidence] = Field(default_factory=list)
    files: list[RepositoryFileEvidence] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
