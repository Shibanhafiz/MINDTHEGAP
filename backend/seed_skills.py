"""Idempotent seed for skill categories and the catalogue.

Run from backend/: python seed_skills.py
Uses the direct Neon connection; never overwrites existing rows.
"""

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.connection import get_migration_url
from app.models import Skill, SkillCategory

CATEGORIES = [
    ("Programming Languages", "Languages used to write software."),
    ("Web Development", "Frontend and backend web technologies."),
    ("Database Management", "Relational and non-relational databases."),
    ("Artificial Intelligence and Machine Learning", "ML frameworks and AI concepts."),
    ("Data Science", "Analysis, visualisation and data tooling."),
    ("Cloud Computing", "Cloud platforms and deployment tooling."),
    ("Cybersecurity", "Security concepts and practices."),
    ("Development Tools", "Version control, containers and operating systems."),
    ("Soft Skills", "Communication and collaboration skills."),
]

CATALOGUE = {
    "Programming Languages": [
        ("Python", "General-purpose programming language."),
        ("Java", "Object-oriented programming language."),
        ("C", "Low-level systems programming language."),
        ("JavaScript", "Language of the web browser."),
        ("TypeScript", "Typed superset of JavaScript."),
    ],
    "Web Development": [
        ("HTML", "Markup language for web pages."),
        ("CSS", "Styling language for web pages."),
        ("React", "Component-based frontend library."),
        ("Next.js", "React framework for web applications."),
        ("FastAPI", "Python API framework."),
    ],
    "Database Management": [
        ("PostgreSQL", "Relational database system."),
        ("MySQL", "Relational database system."),
        ("MongoDB", "Document-oriented database."),
    ],
    "Artificial Intelligence and Machine Learning": [
        ("Machine Learning", "Models that learn from data."),
        ("Deep Learning", "Neural network based learning."),
        ("Natural Language Processing", "Text and language analysis."),
    ],
    "Data Science": [
        ("Data Analysis", "Inspecting and interpreting data."),
        ("Scikit-learn", "Python machine learning library."),
    ],
    "Cloud Computing": [("AWS", "Cloud computing platform.")],
    "Cybersecurity": [
        ("Cybersecurity Fundamentals", "Core security principles and practices.")
    ],
    "Development Tools": [
        ("Git", "Distributed version control."),
        ("GitHub", "Code hosting and collaboration platform."),
        ("Docker", "Containerisation tool."),
        ("Linux", "Operating system and shell environment."),
    ],
    "Soft Skills": [
        ("Communication", "Clear written and verbal communication."),
        ("Teamwork", "Collaborating effectively with others."),
    ],
}


def main() -> None:
    settings = get_settings()
    if not settings.is_database_configured:
        raise RuntimeError("DATABASE_URL is not configured.")

    engine = create_engine(get_migration_url())
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    categories_added = 0
    skills_added = 0

    with factory() as session:
        for name, description in CATEGORIES:
            exists = session.scalar(
                select(SkillCategory.id).where(SkillCategory.name == name)
            )
            if exists:
                continue
            session.add(SkillCategory(name=name, description=description))
            categories_added += 1
        session.commit()

        for category_name, entries in CATALOGUE.items():
            category = session.scalar(
                select(SkillCategory).where(SkillCategory.name == category_name)
            )
            for name, description in entries:
                normalized = name.strip().lower()
                exists = session.scalar(
                    select(Skill.id).where(Skill.normalized_name == normalized)
                )
                if exists:
                    continue
                session.add(
                    Skill(
                        name=name,
                        normalized_name=normalized,
                        category=category_name,
                        category_id=category.id,
                        description=description,
                    )
                )
                skills_added += 1
        session.commit()

    with engine.connect() as connection:
        from sqlalchemy import text

        total_categories = connection.execute(
            text("SELECT count(*) FROM skill_categories")
        ).scalar()
        total_skills = connection.execute(text("SELECT count(*) FROM skills")).scalar()

    print(f"categories added: {categories_added}")
    print(f"skills added: {skills_added}")
    print(f"total categories: {total_categories}")
    print(f"total catalogue skills: {total_skills}")
    engine.dispose()


if __name__ == "__main__":
    main()
