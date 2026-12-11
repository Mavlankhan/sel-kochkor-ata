from typing import Annotated

from fastapi import Depends, Request

from app.features.event.service import EventService


def get_event_service(request: Request) -> EventService:
    # Built once in app/main.py (the composition root) and stored on app.state.
    return request.app.state.event_service


EventServiceDep = Annotated[EventService, Depends(get_event_service)]
