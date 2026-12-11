"""Mudflow sites: the event story block, per-type layers, display ranges, site files."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.features.sites.display import CHANGE_THRESHOLD_DB, DB_RANGE
from app.main import create_app
from testsupport import TINY_FLOW_ID, build_tiny_mudflow, write_tiny_ext

SITE = f"/api/v1/sites/{TINY_FLOW_ID}"


@pytest.fixture
def flow_client(tmp_path: Path) -> Iterator[TestClient]:
    build_tiny_mudflow(tmp_path / "derived", write_tiny_ext(tmp_path / "ext"))
    with TestClient(create_app(Settings(data_dir=tmp_path / "derived"))) as client:
        yield client


def test_mudflow_site_serves_its_event_story_block(flow_client: TestClient) -> None:
    site = flow_client.get(SITE).json()

    assert site["change_type"] == "mudflow"
    block = site["event_story"]
    assert block["event"]["label"] == "Test mudflow"
    assert set(block["story"]) == {"place", "rain", "radar", "tracking", "exposure"}
    # "from" is a Python keyword; the JSON must still use the web's field name.
    # Unused optional fields are left out, as in the web's static files (not null).
    assert block["layers"][0]["frames"][0] == {
        "from": "2026-06-20",
        "to": "2026-07-02",
        "file": "ext/coherence/2026-06-20_2026-07-02.png",
    }


def test_mudflow_site_has_no_water_layer(flow_client: TestClient) -> None:
    site = flow_client.get(SITE).json()

    assert site["layers"] == ["hh", "hv", "rgb"]
    assert flow_client.get(f"{SITE}/layers/water/2026-06-20.png").status_code == 404


def test_site_reports_the_display_ranges_its_images_use(flow_client: TestClient) -> None:
    display = flow_client.get(SITE).json()["display"]

    assert (display["hh"]["min_db"], display["hh"]["max_db"]) == DB_RANGE["hh"]
    assert (display["hv"]["min_db"], display["hv"]["max_db"]) == DB_RANGE["hv"]
    assert display["change_threshold_db"] == CHANGE_THRESHOLD_DB
    assert display["darker_color"].startswith("#")


def test_ext_files_are_served(flow_client: TestClient) -> None:
    rain = flow_client.get(f"{SITE}/files/ext/rain.json")
    corridor = flow_client.get(f"{SITE}/files/ext/corridor.geojson")
    layer = flow_client.get(f"{SITE}/files/layers/hh/2026-06-20.png")

    assert rain.status_code == 200 and rain.json()["series"][0]["mm"] == 4.2
    assert corridor.headers["content-type"] == "application/geo+json"
    assert layer.headers["content-type"] == "image/png"


def test_site_files_are_cacheable_like_layer_images(flow_client: TestClient) -> None:
    file = flow_client.get(f"{SITE}/files/ext/rain.json")
    layer = flow_client.get(f"{SITE}/layers/hh/2026-06-20.png")

    assert file.headers["cache-control"] == layer.headers["cache-control"]


@pytest.mark.parametrize(
    "relative",
    ["stack.npz", "site.json", "ext/missing.json", "ext/../stack.npz", "ext/%2e%2e/stack.npz"],
)
def test_only_existing_ext_and_layer_files_are_served(
    flow_client: TestClient, relative: str
) -> None:
    response = flow_client.get(f"{SITE}/files/{relative}")

    assert response.status_code == 404
    assert response.json()["error"]["code"] in {"file.not_found", "route.not_found"}


def _shipped_sites() -> list[Path]:
    from app.core.config import REPO_ROOT

    return sorted((REPO_ROOT / "data" / "web" / "sites").glob("*.json"))


@pytest.mark.parametrize(
    "shipped", _shipped_sites() or [None], ids=lambda p: p.stem if p else "none"
)
def test_committed_website_site_round_trips_unchanged(shipped: Path | None) -> None:
    """Every real stack the website ships (data/web/sites/, committed) must pass through the
    backend's schema unchanged, so the static site and the API can never disagree."""
    import json

    from app.features.sites.schemas import SiteDetail

    if shipped is None:
        pytest.skip("no site exported to data/web/sites/ yet (pipeline.export_static not run)")
    raw = json.loads(shipped.read_text())

    served = json.loads(SiteDetail.model_validate(raw).model_dump_json())

    assert served.get("event_story") == raw.get("event_story")
    assert served == raw
