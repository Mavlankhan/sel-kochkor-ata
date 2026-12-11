import json
from pathlib import Path

from app.core.errors import ErrorCode, NotFoundError
from app.features.event.schemas import EventDetail, Report


class EventService:
    """Reads the one event file. No cache: the file is small and changes only by hand.

    The API and the website get public reports only. Unpublished numbers live in a local,
    gitignored file and are merged in only by `with_private` (the local conference report)."""

    def __init__(self, event_file: Path) -> None:
        self._file = event_file

    def _load(self) -> EventDetail:
        if not self._file.is_file():
            raise NotFoundError(ErrorCode.EVENT_NOT_FOUND, "No event file has been written yet")
        return EventDetail.model_validate_json(self._file.read_text())

    def get_event(self) -> EventDetail:
        event = self._load()
        return event.model_copy(update={"reports": [r for r in event.reports if r.public]})

    def with_private(self, private_file: Path) -> EventDetail:
        """Every report, with the placeholder replaced by the private file's reports if present."""
        event = self._load()
        if not private_file.is_file():
            return event
        raw = json.loads(private_file.read_text())
        private = [Report.model_validate(r) for r in raw["reports"]]
        if any(r.public for r in private):
            raise ValueError(f"{private_file} must hold unpublished reports only")
        reports = [r for r in event.reports if r.id != raw.get("replaces")] + private
        return EventDetail.model_validate(
            event.model_copy(update={"reports": reports}).model_dump()
        )
