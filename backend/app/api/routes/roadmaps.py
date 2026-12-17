from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db_session, require_csrf
from app.schemas.roadmap import (
    GenerateRoadmapRequest,
    RoadmapDetail,
    RoadmapItemResponse,
    RoadmapItemUpdateRequest,
    RoadmapListResponse,
)
from app.services.roadmaps import (
    RoadmapGapAnalysisMissingError,
    RoadmapGapAnalysisNotFoundError,
    RoadmapItemNotFoundError,
    RoadmapNotFoundError,
    generate_roadmap,
    get_roadmap,
    list_roadmap_items,
    list_roadmaps,
    refresh_roadmap,
    update_roadmap_item,
)

router = APIRouter(tags=["roadmaps"])


@router.get("/roadmaps", response_model=RoadmapListResponse)
def read_roadmaps(
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    return list_roadmaps(session, current_user.id)


@router.post(
    "/roadmaps",
    response_model=RoadmapDetail,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def create_or_refresh_roadmap(
    response: Response,
    payload: GenerateRoadmapRequest | None = None,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    gap_analysis_id = payload.gap_analysis_id if payload is not None else None
    try:
        detail, created = generate_roadmap(session, current_user.id, gap_analysis_id)
    except RoadmapGapAnalysisNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    if not created:
        response.status_code = status.HTTP_200_OK
    return detail


@router.get("/roadmaps/{roadmap_id}", response_model=RoadmapDetail)
def read_roadmap(
    roadmap_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return get_roadmap(session, current_user.id, roadmap_id)
    except RoadmapNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post(
    "/roadmaps/{roadmap_id}/refresh",
    response_model=RoadmapDetail,
    dependencies=[Depends(require_csrf)],
)
def refresh_existing_roadmap(
    roadmap_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return refresh_roadmap(session, current_user.id, roadmap_id)
    except RoadmapNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except RoadmapGapAnalysisMissingError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/roadmaps/{roadmap_id}/items", response_model=list[RoadmapItemResponse])
def read_roadmap_items(
    roadmap_id: str,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return list_roadmap_items(session, current_user.id, roadmap_id)
    except RoadmapNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.patch(
    "/roadmap-items/{item_id}",
    response_model=RoadmapItemResponse,
    dependencies=[Depends(require_csrf)],
)
def edit_roadmap_item(
    item_id: str,
    payload: RoadmapItemUpdateRequest,
    current_user=Depends(get_current_user),
    session: Session = Depends(get_db_session),
):
    try:
        return update_roadmap_item(
            session, current_user.id, item_id, payload.is_completed
        )
    except RoadmapItemNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
