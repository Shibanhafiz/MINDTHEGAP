import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.models import (
    AssessmentAttempt,
    AssessmentAttemptAnswer,
    AssessmentAttemptQuestion,
    AssessmentOption,
    AssessmentQuestion,
    Skill,
    SkillCategory,
    UserSkill,
)
from app.schemas.assessment import (
    AnswerSavedResponse,
    AssessmentCatalogueResponse,
    AssessmentDetailResponse,
    AssessmentSkillSummary,
    AssessmentSubmitResponse,
    AttemptHistoryItem,
    AttemptHistoryResponse,
    AttemptOptionResponse,
    AttemptQuestionResponse,
    AttemptResponse,
    AttemptResultResponse,
    DifficultyAvailability,
    ResultOptionResponse,
    ResultQuestionResponse,
)

QUESTIONS_PER_ATTEMPT = 3
DIFFICULTIES = ("beginner", "intermediate", "advanced")
# Deterministic pass threshold used for assessment-gated skill verification.
# An attempt passes when its server-computed score is at least this percentage.
ASSESSMENT_PASS_THRESHOLD = 60.0
_DIFFICULTY_RANK = {"beginner": 1, "intermediate": 2, "advanced": 3}


def is_passing_score(score: float | None) -> bool:
    return score is not None and score >= ASSESSMENT_PASS_THRESHOLD


class AssessmentNotFoundError(AppError):
    pass


class AssessmentUnavailableError(AppError):
    pass


class AttemptNotFoundError(AppError):
    pass


class AttemptAlreadySubmittedError(AppError):
    pass


class AttemptNotSubmittedError(AppError):
    pass


class InvalidAttemptAnswerError(AppError):
    pass


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _parse_uuid(value) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise AssessmentNotFoundError("Skill not found.")


def _skill_info(session: Session, skill_id: uuid.UUID):
    row = session.execute(
        select(Skill, SkillCategory.name)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(Skill.id == skill_id)
    ).first()
    return row


def _difficulty_counts(session: Session, skill_id: uuid.UUID) -> dict[str, int]:
    rows = session.execute(
        select(AssessmentQuestion.difficulty, func.count(AssessmentQuestion.id))
        .where(
            AssessmentQuestion.skill_id == skill_id,
            AssessmentQuestion.is_active.is_(True),
        )
        .group_by(AssessmentQuestion.difficulty)
    ).all()
    counts = {difficulty: 0 for difficulty in DIFFICULTIES}
    for difficulty, count in rows:
        if difficulty in counts:
            counts[difficulty] = count
    return counts


def _difficulty_counts_by_skill(
    session: Session, skill_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict[str, int]]:
    """One grouped query for the catalogue instead of one query per skill."""
    if not skill_ids:
        return {}
    rows = session.execute(
        select(
            AssessmentQuestion.skill_id,
            AssessmentQuestion.difficulty,
            func.count(AssessmentQuestion.id),
        )
        .where(
            AssessmentQuestion.skill_id.in_(skill_ids),
            AssessmentQuestion.is_active.is_(True),
        )
        .group_by(AssessmentQuestion.skill_id, AssessmentQuestion.difficulty)
    ).all()
    result: dict[uuid.UUID, dict[str, int]] = {}
    for skill_id, difficulty, count in rows:
        counts = result.setdefault(skill_id, {d: 0 for d in DIFFICULTIES})
        if difficulty in counts:
            counts[difficulty] = count
    return result


def _difficulty_entries(counts: dict[str, int]) -> list[DifficultyAvailability]:
    entries = []
    for difficulty in DIFFICULTIES:
        count = counts.get(difficulty, 0)
        available = count >= QUESTIONS_PER_ATTEMPT
        entries.append(
            DifficultyAvailability(
                difficulty=difficulty,
                question_count=QUESTIONS_PER_ATTEMPT if available else count,
                available=available,
            )
        )
    return entries


def get_catalogue(session: Session) -> AssessmentCatalogueResponse:
    rows = session.execute(
        select(AssessmentQuestion.skill_id)
        .where(AssessmentQuestion.is_active.is_(True))
        .group_by(AssessmentQuestion.skill_id)
    ).scalars().all()
    skill_ids = list(rows)
    if not skill_ids:
        return AssessmentCatalogueResponse(
            questions_per_attempt=QUESTIONS_PER_ATTEMPT,
            pass_threshold=ASSESSMENT_PASS_THRESHOLD,
            skills=[],
        )

    skills = session.execute(
        select(Skill, SkillCategory.name)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(Skill.id.in_(skill_ids))
        .order_by(Skill.name)
    ).all()

    counts_by_skill = _difficulty_counts_by_skill(session, skill_ids)
    summaries: list[AssessmentSkillSummary] = []
    for skill, category_name in skills:
        counts = counts_by_skill.get(skill.id, {})
        difficulties = _difficulty_entries(counts)
        if not any(item.available for item in difficulties):
            continue
        summaries.append(
            AssessmentSkillSummary(
                skill_id=str(skill.id),
                skill_name=skill.name,
                category_name=category_name or skill.category,
                difficulties=difficulties,
            )
        )

    return AssessmentCatalogueResponse(
        questions_per_attempt=QUESTIONS_PER_ATTEMPT,
        pass_threshold=ASSESSMENT_PASS_THRESHOLD,
        skills=summaries,
    )


def get_skill_assessment(session: Session, skill_id: str) -> AssessmentDetailResponse:
    parsed_id = _parse_uuid(skill_id)
    row = _skill_info(session, parsed_id)
    if row is None:
        raise AssessmentNotFoundError("Skill not found.")
    skill, category_name = row
    counts = _difficulty_counts(session, parsed_id)
    return AssessmentDetailResponse(
        skill_id=str(skill.id),
        skill_name=skill.name,
        category_name=category_name or skill.category,
        description=skill.description,
        questions_per_attempt=QUESTIONS_PER_ATTEMPT,
        pass_threshold=ASSESSMENT_PASS_THRESHOLD,
        difficulties=_difficulty_entries(counts),
    )


def _load_attempt(session: Session, user_id, attempt_id: uuid.UUID):
    return session.scalar(
        select(AssessmentAttempt)
        .options(
            selectinload(AssessmentAttempt.question_links)
            .selectinload(AssessmentAttemptQuestion.question)
            .selectinload(AssessmentQuestion.options),
            selectinload(AssessmentAttempt.answers),
        )
        .where(
            AssessmentAttempt.id == attempt_id,
            AssessmentAttempt.user_id == user_id,
        )
    )


def _attempt_response(session: Session, attempt: AssessmentAttempt) -> AttemptResponse:
    row = _skill_info(session, attempt.skill_id)
    if row is None:
        raise AttemptNotFoundError("Attempt not found.")
    skill, category_name = row
    answers = {answer.question_id: answer for answer in attempt.answers}

    questions = []
    for link in attempt.question_links:
        question = link.question
        answer = answers.get(question.id)
        questions.append(
            AttemptQuestionResponse(
                id=str(question.id),
                question_text=question.question_text,
                display_order=link.display_order,
                options=[
                    AttemptOptionResponse(
                        id=str(option.id),
                        option_text=option.option_text,
                        display_order=option.display_order,
                    )
                    for option in sorted(question.options, key=lambda item: item.display_order)
                ],
                selected_option_id=str(answer.selected_option_id) if answer else None,
            )
        )

    return AttemptResponse(
        id=str(attempt.id),
        skill_id=str(skill.id),
        skill_name=skill.name,
        category_name=category_name or skill.category,
        difficulty=attempt.difficulty,
        status=attempt.status,
        total_questions=attempt.total_questions,
        correct_answers=attempt.correct_answers,
        score_percentage=attempt.score_percentage,
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
        time_taken_seconds=attempt.time_taken_seconds,
        answered_count=len(answers),
        questions=questions,
    )


def start_attempt(
    session: Session, user_id, skill_id: str, difficulty: str
) -> tuple[AttemptResponse, bool]:
    parsed_id = _parse_uuid(skill_id)
    if _skill_info(session, parsed_id) is None:
        raise AssessmentNotFoundError("Skill not found.")
    if difficulty not in DIFFICULTIES:
        raise AssessmentNotFoundError("Unknown difficulty.")

    existing = session.scalar(
        select(AssessmentAttempt)
        .where(
            AssessmentAttempt.user_id == user_id,
            AssessmentAttempt.skill_id == parsed_id,
            AssessmentAttempt.difficulty == difficulty,
            AssessmentAttempt.status == "in_progress",
        )
        .order_by(AssessmentAttempt.started_at.desc())
    )
    if existing is not None:
        return _attempt_response(session, existing), False

    counts = _difficulty_counts(session, parsed_id)
    available = counts.get(difficulty, 0)
    if available < QUESTIONS_PER_ATTEMPT:
        raise AssessmentUnavailableError(
            f"This assessment needs at least {QUESTIONS_PER_ATTEMPT} active "
            f"questions. Only {available} are available."
        )

    questions = session.scalars(
        select(AssessmentQuestion)
        .where(
            AssessmentQuestion.skill_id == parsed_id,
            AssessmentQuestion.difficulty == difficulty,
            AssessmentQuestion.is_active.is_(True),
        )
        .order_by(func.random())
        .limit(QUESTIONS_PER_ATTEMPT)
    ).all()

    now = datetime.now(timezone.utc)
    attempt = AssessmentAttempt(
        user_id=user_id,
        skill_id=parsed_id,
        difficulty=difficulty,
        total_questions=len(questions),
        correct_answers=0,
        status="in_progress",
        started_at=now,
    )
    session.add(attempt)
    try:
        session.flush()
        for order, question in enumerate(questions, start=1):
            session.add(
                AssessmentAttemptQuestion(
                    attempt_id=attempt.id,
                    question_id=question.id,
                    display_order=order,
                )
            )
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(AssessmentAttempt).where(
                AssessmentAttempt.user_id == user_id,
                AssessmentAttempt.skill_id == parsed_id,
                AssessmentAttempt.difficulty == difficulty,
                AssessmentAttempt.status == "in_progress",
            )
        )
        if existing is not None:
            return _attempt_response(session, existing), False
        raise

    attempt = _load_attempt(session, user_id, attempt.id)
    if attempt is None:
        raise AttemptNotFoundError("Attempt not found.")
    return _attempt_response(session, attempt), True


def get_attempt(session: Session, user_id, attempt_id: uuid.UUID) -> AttemptResponse:
    attempt = _load_attempt(session, user_id, attempt_id)
    if attempt is None:
        raise AttemptNotFoundError("Attempt not found.")
    return _attempt_response(session, attempt)


def save_answer(
    session: Session,
    user_id,
    attempt_id: uuid.UUID,
    question_id: uuid.UUID,
    selected_option_id: uuid.UUID,
) -> AnswerSavedResponse:
    attempt = session.scalar(
        select(AssessmentAttempt)
        .where(
            AssessmentAttempt.id == attempt_id,
            AssessmentAttempt.user_id == user_id,
        )
        .with_for_update()
    )
    if attempt is None:
        raise AttemptNotFoundError("Attempt not found.")
    if attempt.status != "in_progress":
        raise AttemptAlreadySubmittedError(
            "This assessment has already been submitted and cannot be changed."
        )

    link = session.scalar(
        select(AssessmentAttemptQuestion).where(
            AssessmentAttemptQuestion.attempt_id == attempt.id,
            AssessmentAttemptQuestion.question_id == question_id,
        )
    )
    if link is None:
        raise InvalidAttemptAnswerError("Question does not belong to this attempt.")

    option = session.get(AssessmentOption, selected_option_id)
    if option is None or option.question_id != question_id:
        raise InvalidAttemptAnswerError(
            "Selected option does not belong to this question."
        )

    answer = session.scalar(
        select(AssessmentAttemptAnswer).where(
            AssessmentAttemptAnswer.attempt_id == attempt.id,
            AssessmentAttemptAnswer.question_id == question_id,
        )
    )
    now = datetime.now(timezone.utc)
    if answer is None:
        answer = AssessmentAttemptAnswer(
            attempt_id=attempt.id,
            question_id=question_id,
            selected_option_id=selected_option_id,
            is_correct=option.is_correct,
            answered_at=now,
        )
        session.add(answer)
    else:
        answer.selected_option_id = selected_option_id
        answer.is_correct = option.is_correct
        answer.answered_at = now

    session.flush()
    answered_count = session.scalar(
        select(func.count(AssessmentAttemptAnswer.id)).where(
            AssessmentAttemptAnswer.attempt_id == attempt.id
        )
    )
    session.commit()
    return AnswerSavedResponse(
        attempt_id=str(attempt.id),
        question_id=str(question_id),
        selected_option_id=str(selected_option_id),
        answered_count=answered_count or 0,
        total_questions=attempt.total_questions,
    )


def _upgrade_verification(
    record: UserSkill, difficulty: str, score: float
) -> None:
    """Apply assessment-verified metadata without touching self-declared fields."""
    confidence = int(round(score))
    source = f"assessment:{difficulty}"
    if record.evidence_type == "assessment_verified" and record.confidence is not None:
        current_difficulty = (
            record.source.split(":", 1)[1]
            if record.source and record.source.startswith("assessment:")
            else ""
        )
        current_rank = _DIFFICULTY_RANK.get(current_difficulty, 0)
        new_rank = _DIFFICULTY_RANK.get(difficulty, 0)
        if confidence < record.confidence:
            return
        if confidence == record.confidence and new_rank <= current_rank:
            return
    record.evidence_type = "assessment_verified"
    record.source = source
    record.confidence = confidence


def _apply_assessment_verification(
    session: Session, user_id, skill_id: uuid.UUID, difficulty: str, score: float
) -> None:
    """Record verified evidence after a passed attempt.

    If the skill is already on the profile, only verification metadata changes;
    the learner's declared proficiency, source, years, URL and notes are kept.
    If it is not on the profile, a record is added using the passed difficulty
    as the proficiency level.
    """
    existing = session.scalar(
        select(UserSkill)
        .where(UserSkill.user_id == user_id, UserSkill.skill_id == skill_id)
        .with_for_update()
    )
    if existing is not None:
        _upgrade_verification(existing, difficulty, score)
        return

    try:
        with session.begin_nested():
            session.add(
                UserSkill(
                    user_id=user_id,
                    skill_id=skill_id,
                    proficiency_level=difficulty,
                    acquisition_source="other",
                    evidence_type="assessment_verified",
                    source=f"assessment:{difficulty}",
                    confidence=int(round(score)),
                )
            )
            session.flush()
        return
    except IntegrityError:
        # A concurrent submission created the profile record first. Upgrade that
        # row instead of failing the submission (and never create a duplicate).
        existing = session.scalar(
            select(UserSkill)
            .where(UserSkill.user_id == user_id, UserSkill.skill_id == skill_id)
            .with_for_update()
        )
        if existing is None:
            raise
    _upgrade_verification(existing, difficulty, score)


def submit_attempt(
    session: Session, user_id, attempt_id: uuid.UUID
) -> AssessmentSubmitResponse:
    attempt = session.scalar(
        select(AssessmentAttempt)
        .where(
            AssessmentAttempt.id == attempt_id,
            AssessmentAttempt.user_id == user_id,
        )
        .with_for_update()
    )
    if attempt is None:
        raise AttemptNotFoundError("Attempt not found.")
    if attempt.status == "submitted":
        raise AttemptAlreadySubmittedError(
            "This assessment has already been submitted."
        )

    answers = session.scalars(
        select(AssessmentAttemptAnswer).where(
            AssessmentAttemptAnswer.attempt_id == attempt.id
        )
    ).all()
    option_ids = {answer.selected_option_id for answer in answers}
    options = {}
    if option_ids:
        options = {
            option.id: option
            for option in session.scalars(
                select(AssessmentOption).where(AssessmentOption.id.in_(option_ids))
            ).all()
        }

    correct = 0
    for answer in answers:
        option = options.get(answer.selected_option_id)
        answer.is_correct = bool(
            option is not None
            and option.question_id == answer.question_id
            and option.is_correct
        )
        if answer.is_correct:
            correct += 1

    total = attempt.total_questions
    score = round((correct / total) * 100, 2) if total else 0.0
    now = datetime.now(timezone.utc)
    elapsed = max(0, int((now - _aware(attempt.started_at)).total_seconds()))

    attempt.status = "submitted"
    attempt.correct_answers = correct
    attempt.score_percentage = score
    attempt.submitted_at = now
    attempt.time_taken_seconds = elapsed
    passed = is_passing_score(score)
    if passed:
        _apply_assessment_verification(
            session, user_id, attempt.skill_id, attempt.difficulty, score
        )
    session.commit()

    return AssessmentSubmitResponse(
        id=str(attempt.id),
        status=attempt.status,
        total_questions=total,
        correct_answers=correct,
        score_percentage=score,
        submitted_at=now,
        time_taken_seconds=elapsed,
        passed=passed,
        pass_threshold=ASSESSMENT_PASS_THRESHOLD,
    )


def list_attempts(
    session: Session, user_id, limit: int = 10, offset: int = 0
) -> AttemptHistoryResponse:
    total = session.scalar(
        select(func.count(AssessmentAttempt.id)).where(
            AssessmentAttempt.user_id == user_id
        )
    )
    rows = session.execute(
        select(AssessmentAttempt, Skill.name, SkillCategory.name)
        .join(Skill, AssessmentAttempt.skill_id == Skill.id)
        .outerjoin(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(AssessmentAttempt.user_id == user_id)
        .order_by(AssessmentAttempt.started_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    items = [
        AttemptHistoryItem(
            id=str(attempt.id),
            skill_id=str(attempt.skill_id),
            skill_name=skill_name,
            category_name=category_name,
            difficulty=attempt.difficulty,
            status=attempt.status,
            total_questions=attempt.total_questions,
            correct_answers=attempt.correct_answers,
            score_percentage=attempt.score_percentage,
            started_at=attempt.started_at,
            submitted_at=attempt.submitted_at,
            time_taken_seconds=attempt.time_taken_seconds,
            passed=(
                is_passing_score(attempt.score_percentage)
                if attempt.status == "submitted"
                else None
            ),
        )
        for attempt, skill_name, category_name in rows
    ]
    return AttemptHistoryResponse(
        items=items,
        total=total or 0,
        limit=limit,
        offset=offset,
        pass_threshold=ASSESSMENT_PASS_THRESHOLD,
    )


def get_result(
    session: Session, user_id, attempt_id: uuid.UUID
) -> AttemptResultResponse:
    attempt = _load_attempt(session, user_id, attempt_id)
    if attempt is None:
        raise AttemptNotFoundError("Attempt not found.")
    if attempt.status != "submitted":
        raise AttemptNotSubmittedError(
            "This assessment has not been submitted yet."
        )
    if attempt.score_percentage is None or attempt.submitted_at is None:
        raise AttemptNotSubmittedError("This assessment result is not available.")

    row = _skill_info(session, attempt.skill_id)
    if row is None:
        raise AttemptNotFoundError("Attempt not found.")
    skill, category_name = row
    answers = {answer.question_id: answer for answer in attempt.answers}

    questions = []
    for link in attempt.question_links:
        question = link.question
        answer = answers.get(question.id)
        options = sorted(question.options, key=lambda item: item.display_order)
        correct_option = next((option for option in options if option.is_correct), None)
        if correct_option is None:
            raise AppError("Question bank is missing a correct option.")
        questions.append(
            ResultQuestionResponse(
                id=str(question.id),
                question_text=question.question_text,
                explanation=question.explanation,
                display_order=link.display_order,
                selected_option_id=str(answer.selected_option_id) if answer else None,
                correct_option_id=str(correct_option.id),
                is_correct=bool(answer and answer.is_correct),
                options=[
                    ResultOptionResponse(
                        id=str(option.id),
                        option_text=option.option_text,
                        display_order=option.display_order,
                        is_selected=bool(
                            answer and answer.selected_option_id == option.id
                        ),
                        is_correct=option.is_correct,
                    )
                    for option in options
                ],
            )
        )

    return AttemptResultResponse(
        id=str(attempt.id),
        skill_id=str(skill.id),
        skill_name=skill.name,
        category_name=category_name or skill.category,
        difficulty=attempt.difficulty,
        status=attempt.status,
        total_questions=attempt.total_questions,
        correct_answers=attempt.correct_answers,
        score_percentage=attempt.score_percentage,
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
        time_taken_seconds=attempt.time_taken_seconds or 0,
        passed=is_passing_score(attempt.score_percentage),
        pass_threshold=ASSESSMENT_PASS_THRESHOLD,
        questions=questions,
    )
