import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, field_validator

Difficulty = Literal["beginner", "intermediate", "advanced"]

DIFFICULTIES = ("beginner", "intermediate", "advanced")


class StartAssessmentRequest(BaseModel):
    difficulty: Difficulty


class AnswerSaveRequest(BaseModel):
    question_id: uuid.UUID
    selected_option_id: uuid.UUID

    @field_validator("question_id", "selected_option_id")
    @classmethod
    def validate_uuid(cls, value):
        if value.int == 0:
            raise ValueError("Identifier must be a valid UUID.")
        return value


class DifficultyAvailability(BaseModel):
    difficulty: str
    question_count: int
    available: bool


class AssessmentSkillSummary(BaseModel):
    skill_id: str
    skill_name: str
    category_name: str | None = None
    difficulties: list[DifficultyAvailability]


class AssessmentCatalogueResponse(BaseModel):
    questions_per_attempt: int
    pass_threshold: float = 60.0
    skills: list[AssessmentSkillSummary]


class AssessmentDetailResponse(AssessmentSkillSummary):
    description: str | None = None
    questions_per_attempt: int
    pass_threshold: float = 60.0


class AttemptOptionResponse(BaseModel):
    id: str
    option_text: str
    display_order: int


class AttemptQuestionResponse(BaseModel):
    id: str
    question_text: str
    display_order: int
    options: list[AttemptOptionResponse]
    selected_option_id: str | None = None


class AttemptResponse(BaseModel):
    id: str
    skill_id: str
    skill_name: str
    category_name: str | None = None
    difficulty: str
    status: str
    total_questions: int
    correct_answers: int
    score_percentage: float | None = None
    started_at: datetime
    submitted_at: datetime | None = None
    time_taken_seconds: int | None = None
    answered_count: int
    questions: list[AttemptQuestionResponse]


class AnswerSavedResponse(BaseModel):
    attempt_id: str
    question_id: str
    selected_option_id: str
    answered_count: int
    total_questions: int


class AssessmentSubmitResponse(BaseModel):
    id: str
    status: str
    total_questions: int
    correct_answers: int
    score_percentage: float
    submitted_at: datetime
    time_taken_seconds: int
    passed: bool
    pass_threshold: float


class AttemptHistoryItem(BaseModel):
    id: str
    skill_id: str
    skill_name: str
    category_name: str | None = None
    difficulty: str
    status: str
    total_questions: int
    correct_answers: int
    score_percentage: float | None = None
    started_at: datetime
    submitted_at: datetime | None = None
    time_taken_seconds: int | None = None
    passed: bool | None = None


class AttemptHistoryResponse(BaseModel):
    items: list[AttemptHistoryItem]
    total: int
    limit: int
    offset: int
    pass_threshold: float = 60.0


class ResultOptionResponse(BaseModel):
    id: str
    option_text: str
    display_order: int
    is_selected: bool
    is_correct: bool


class ResultQuestionResponse(BaseModel):
    id: str
    question_text: str
    explanation: str
    display_order: int
    selected_option_id: str | None = None
    correct_option_id: str
    is_correct: bool
    options: list[ResultOptionResponse]


class AttemptResultResponse(BaseModel):
    id: str
    skill_id: str
    skill_name: str
    category_name: str | None = None
    difficulty: str
    status: str
    total_questions: int
    correct_answers: int
    score_percentage: float
    started_at: datetime
    submitted_at: datetime
    time_taken_seconds: int
    passed: bool
    pass_threshold: float
    questions: list[ResultQuestionResponse]
