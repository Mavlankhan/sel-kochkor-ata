from typing import Any

from fastapi import APIRouter

from app.core.errors import ErrorResponse
from app.features.event.dependencies import EventServiceDep
from app.features.event.schemas import EventDetail

router = APIRouter(tags=["event"])

_NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "The event file has not been written yet."}
}


@router.get(
    "/event",
    summary="The event and its sources",
    description=(
        "What happened, every public report of it (each with its own numbers, never merged),"
        " the study area and the image stacks prepared for it. The website starts here."
    ),
    response_model=EventDetail,
    responses=_NOT_FOUND,
)
def get_event(service: EventServiceDep) -> EventDetail:
    return service.get_event()
