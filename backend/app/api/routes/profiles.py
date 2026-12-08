from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.schemas.profile import ProfileResponse, ProfileUpdate
from app.services.profile import get_or_create_profile, to_response, update_profile

router = APIRouter(tags=["profiles"])


@router.get("/me", response_model=ProfileResponse)
def get_my_profile(
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    profile, user = get_or_create_profile(session, current_user.id)
    return to_response(profile, user)


@router.patch("/me", response_model=ProfileResponse, dependencies=[Depends(require_csrf)])
def update_my_profile(
    payload: ProfileUpdate,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    profile, user = update_profile(session, current_user.id, payload)
    return to_response(profile, user)
