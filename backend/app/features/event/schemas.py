"""The event the whole website is built around: what happened, who reported it, and which
prepared stacks (sites) belong to it. The web starts from this file; stack ids stay internal.

Reports keep every version of the numbers side by side. Disagreements between sources are
shown as they are, never reconciled. `public: false` marks a source that has not been
published: the committed file holds only a placeholder for it, its numbers stay in the
gitignored data/private/ and never reach the API or the website."""

import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class LocalText(BaseModel):
    """The same text in Russian (first) and English (for OSCE readers)."""

    ru: str
    en: str


class SourceRef(BaseModel):
    name: str
    url: str | None = None


class Settlement(BaseModel):
    names: list[str] = Field(
        min_length=1, description="Every spelling found in the sources, preferred first"
    )
    lon: float | None = None
    lat: float | None = None
    osm: str | None = Field(default=None, description='OSM element, e.g. "node/296218974"')
    note: LocalText | None = None


class Figure(BaseModel):
    """One number exactly as a source gives it."""

    key: str = Field(pattern=r"^[a-z][a-z0-9_]*$", description="e.g. yards_flooded")
    value: float
    unit: LocalText
    label: LocalText
    scope: LocalText = Field(description="What the number covers, e.g. which settlements")


class Report(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$")
    source: SourceRef
    published: dt.date | None = Field(description="Publication or letter date")
    public: bool = Field(description="False = not published; show with its own label only")
    label: LocalText = Field(description="How the site captions this source")
    figures: list[Figure]
    note: LocalText | None = None


StackRole = Literal["radar-l", "radar-c", "optical", "rain", "terrain", "exposure"]


class Stack(BaseModel):
    """One prepared image stack (a pipeline site). The web shows sensor and dates, not the id."""

    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$")
    role: StackRole
    sensor: str
    product: str
    track: str | None = None
    dates: list[dt.date]
    event_pair: tuple[dt.date, dt.date] | None = Field(
        default=None, description="Last date before and first date after the event"
    )
    status: Literal["planned", "ready"] = Field(description="ready = exported to data/web/")


class EventDetail(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$")
    title: LocalText
    date: dt.date
    time_local: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    time_utc: dt.datetime | None = None
    timezone: str = "Asia/Bishkek"
    place: LocalText
    settlements: list[Settlement]
    bbox_relief: tuple[float, float, float, float] = Field(description="west, south, east, north")
    bbox_change: tuple[float, float, float, float] = Field(description="west, south, east, north")
    reports: list[Report] = Field(min_length=1)
    stacks: list[Stack]

    @model_validator(mode="after")
    def _ids_unique_and_one_public_report(self) -> "EventDetail":
        for name, ids in (
            ("report", [r.id for r in self.reports]),
            ("stack", [s.id for s in self.stacks]),
        ):
            if len(ids) != len(set(ids)):
                raise ValueError(f"duplicate {name} id")
        if not any(report.public for report in self.reports):
            raise ValueError("at least one report must be public: the headline numbers need one")
        return self
