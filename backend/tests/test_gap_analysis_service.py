from __future__ import annotations

from sqlalchemy import select

from app.database.connection import get_session
from app.models import Skill, SkillCategory
from app.services.skill_extraction import extract_skills_from_text


def _seed():
    session = get_session()
    cats = {}
    for name in ["Programming Languages", "Web Development", "Database Management", "Development Tools", "Data Science", "Soft Skills"]:
        row = session.scalar(select(SkillCategory).where(SkillCategory.name == name))
        if row is None:
            row = SkillCategory(name=name); session.add(row); session.flush()
        cats[name] = row.id
    for name, cat in [("Python","Programming Languages"),("JavaScript","Programming Languages"),("React","Web Development"),("FastAPI","Web Development"),("PostgreSQL","Database Management"),("Docker","Development Tools"),("Git","Development Tools"),("TypeScript","Programming Languages"),("Next.js","Web Development")]:
        if not session.scalar(select(Skill).where(Skill.normalized_name==name.lower())):
            session.add(Skill(name=name, normalized_name=name.lower(), category=cat, category_id=cats[cat]))
    session.commit(); session.close()


def test_extract_skills_required_preferred_aliases_and_no_duplicates(db):
    _seed()
    session = get_session()
    text = """
    We are hiring a backend intern.
    Requirements:
    - Strong Python and FastAPI experience
    - Knowledge of PostgreSQL
    - Git version control
    Nice to have:
    - React.js experience
    - Docker
    - python scripting
    """
    result = extract_skills_from_text(session, text)
    req = {s['skill_name'] for s in result['required']}
    pref = {s['skill_name'] for s in result['preferred']}
    assert 'Python' in req
    assert 'FastAPI' in req
    assert 'PostgreSQL' in req
    assert 'Git' in req
    assert 'React' in pref
    assert 'Docker' in pref
    # no duplicate python
    all_names = [s['skill_name'] for s in result['required'] + result['preferred']]
    assert all_names.count('Python') == 1
    session.close()


def test_extract_skills_ignores_unrelated_substrings(db):
    _seed()
    session = get_session()
    text = "We need a good communicator and scalable systems. No programming language named."
    result = extract_skills_from_text(session, text)
    names = {s['skill_name'] for s in result['required'] + result['preferred']}
    assert 'C' not in names
    assert 'Git' not in names
    session.close()


def test_extract_skills_does_not_match_js_inside_reactjs(db):
    _seed()
    session = get_session()
    text = """
    Requirements:
    - React.js experience
    Nice to have:
    - Next.js
    """
    result = extract_skills_from_text(session, text)
    names = {s['skill_name'] for s in result['required'] + result['preferred']}
    assert 'React' in names
    assert 'JavaScript' not in names
    assert 'TypeScript' not in names
    session.close()
