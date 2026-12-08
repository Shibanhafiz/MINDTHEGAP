from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Profile, User
from app.schemas.profile import ProfileResponse, ProfileUpdate

EDITABLE_FIELDS = {
    "institution",
    "department",
    "education_level",
    "current_academic_year",
    "graduation_year",
    "bio",
    "location",
    "career_interests",
}


def to_response(profile: Profile, user: User) -> ProfileResponse:
    return ProfileResponse(
        id=str(profile.id),
        role=profile.role,
        full_name=user.full_name,
        email=user.email,
        institution=profile.institution,
        department=profile.department,
        education_level=profile.education_level,
        current_academic_year=profile.current_academic_year,
        graduation_year=profile.graduation_year,
        bio=profile.bio,
        location=profile.location,
        career_interests=profile.career_interests,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


def get_or_create_profile(session: Session, user_id) -> tuple[Profile, User]:
    user = session.get(User, user_id)
    if user is None:
        from app.core.errors import AppError

        raise AppError("User not found.")
    profile = session.get(Profile, user_id)
    if profile is None:
        profile = Profile(id=user_id, role="student")
        session.add(profile)
        session.commit()
        session.refresh(profile)
    return profile, user


def update_profile(
    session: Session, user_id, payload: ProfileUpdate
) -> tuple[Profile, User]:
    profile, user = get_or_create_profile(session, user_id)
    for field in EDITABLE_FIELDS:
        if field in payload.model_fields_set:
            setattr(profile, field, getattr(payload, field))
    session.commit()
    session.refresh(profile)
    return profile, user
