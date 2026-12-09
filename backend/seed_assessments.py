"""Idempotent seed for the assessment question bank.

Run from backend/: python seed_assessments.py
Uses the direct Neon connection. Missing questions are inserted; existing
questions, options and all user attempts are left untouched.
"""

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.connection import get_migration_url
from app.services.assessment_seed import seed_assessment_bank


def main() -> None:
    settings = get_settings()
    if not settings.is_database_configured:
        raise RuntimeError("DATABASE_URL is not configured.")

    engine = create_engine(get_migration_url())
    factory = sessionmaker(bind=engine, expire_on_commit=False)

    with factory() as session:
        result = seed_assessment_bank(session)

    with engine.connect() as connection:
        question_count = connection.execute(
            text("SELECT count(*) FROM assessment_questions")
        ).scalar()
        option_count = connection.execute(
            text("SELECT count(*) FROM assessment_options")
        ).scalar()
        correct_count = connection.execute(
            text("SELECT count(*) FROM assessment_options WHERE is_correct")
        ).scalar()

    print(f"questions added: {result['questions_added']}")
    print(f"options added: {result['options_added']}")
    if result["skipped_skills"]:
        print("skipped (skill missing from catalogue):", ", ".join(result["skipped_skills"]))
    print(f"total questions: {question_count}")
    print(f"total options: {option_count}")
    print(f"correct options: {correct_count}")
    engine.dispose()


if __name__ == "__main__":
    main()
