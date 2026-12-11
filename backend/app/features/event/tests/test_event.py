"""The event file: schema rules, the route, and the export that the website starts from."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import REPO_ROOT, Settings
from app.features.event.schemas import EventDetail
from app.features.event.service import EventService
from app.main import create_app
from pipeline.export_static import export_event

COMMITTED = REPO_ROOT / "data" / "event.json"


def _event() -> dict:
    return json.loads(COMMITTED.read_text())


def test_committed_event_file_holds_no_unpublished_numbers() -> None:
    event = EventDetail.model_validate(_event())

    public_yards = [
        f.value for r in event.reports if r.public for f in r.figures if f.key == "yards_flooded"
    ]
    assert public_yards == [417]
    # Unpublished sources may appear only as a placeholder without numbers.
    assert all(not r.figures for r in event.reports if not r.public)


def test_api_and_export_serve_public_reports_only(tmp_path: Path) -> None:
    client = TestClient(create_app(Settings(data_dir=tmp_path, event_file=COMMITTED)))
    export_event(COMMITTED, tmp_path, prepared=set())

    served = client.get("/api/v1/event").json()["reports"]
    written = json.loads((tmp_path / "event.json").read_text())["reports"]
    assert served == written
    assert served and all(r["public"] for r in served)


def test_private_file_replaces_the_placeholder_locally(tmp_path: Path) -> None:
    private = tmp_path / "event-private.json"
    report = {
        "id": "private-one",
        "source": {"name": "letter"},
        "published": "2026-12-01",
        "public": False,
        "label": {"ru": "оперативная", "en": "operational"},
        "figures": [
            {
                "key": "yards_flooded",
                "value": 7,
                "unit": {"ru": "дворов", "en": "yards"},
                "label": {"ru": "дворы", "en": "yards"},
                "scope": {"ru": "село", "en": "village"},
            }
        ],
    }
    private.write_text(json.dumps({"replaces": "mchs-operational", "reports": [report]}))

    merged = EventService(COMMITTED).with_private(private)

    ids = [r.id for r in merged.reports]
    assert "private-one" in ids and "mchs-operational" not in ids
    assert EventService(COMMITTED).with_private(tmp_path / "absent.json").reports


def test_private_file_must_not_hold_public_reports(tmp_path: Path) -> None:
    private = tmp_path / "event-private.json"
    public_report = _event()["reports"][0]
    private.write_text(json.dumps({"replaces": "mchs-operational", "reports": [public_report]}))

    with pytest.raises(ValueError, match="unpublished"):
        EventService(COMMITTED).with_private(private)


def test_an_event_without_a_public_report_is_rejected() -> None:
    raw = _event()
    raw["reports"] = [r for r in raw["reports"] if not r["public"]]
    assert raw["reports"], "the committed file keeps the unpublished placeholder"

    with pytest.raises(ValidationError, match="public"):
        EventDetail.model_validate(raw)


def test_duplicate_stack_ids_are_rejected() -> None:
    raw = _event()
    raw["stacks"].append(raw["stacks"][0])

    with pytest.raises(ValidationError, match="duplicate stack id"):
        EventDetail.model_validate(raw)


def test_route_serves_the_event_and_404s_without_a_file(tmp_path: Path) -> None:
    ok = TestClient(create_app(Settings(data_dir=tmp_path, event_file=COMMITTED)))
    missing = TestClient(create_app(Settings(data_dir=tmp_path, event_file=tmp_path / "no.json")))

    response = ok.get("/api/v1/event")
    assert response.status_code == 200
    assert response.json()["id"] == "kochkor-ata-2026-07-13"
    gone = missing.get("/api/v1/event")
    assert gone.status_code == 404
    assert gone.json()["error"]["code"] == "event.not_found"


def test_export_marks_only_exported_stacks_ready(tmp_path: Path) -> None:
    export_event(COMMITTED, tmp_path, prepared={"kochkor-ata-nisar-092d"})

    written = json.loads((tmp_path / "event.json").read_text())
    status = {stack["id"]: stack["status"] for stack in written["stacks"]}
    assert status["kochkor-ata-nisar-092d"] == "ready"
    assert {s for s, v in status.items() if v == "ready"} == {"kochkor-ata-nisar-092d"}


def test_local_private_file_is_valid_when_present() -> None:
    private = Settings().event_private_file
    if not private.is_file():
        pytest.skip("no local data/private/event-private.json (expected on a fresh clone)")

    merged = EventService(COMMITTED).with_private(private)

    assert any(not r.public and r.figures for r in merged.reports)
