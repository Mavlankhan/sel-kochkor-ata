"""Builds data/manifest.json (NISAR stacks for pipeline.prepare_nisar) from the cached ASF
search (data/cache/search/n_GCOV.json, n_GUNW.json) and data/event.json.

    uv run python -m pipeline.make_manifest     # rerun after editing either input
"""

import json
from itertools import pairwise
from pathlib import Path
from typing import Any

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.prepare_nisar import MANIFEST_PATH, Manifest

SEARCH_DIR = REPO_ROOT / "data" / "cache" / "search"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
PROVISIONAL_GCOV = "NISAR_L2_GCOV_PROVISIONAL_V1"
PROVISIONAL_GUNW = "NISAR_L2_GUNW_PROVISIONAL_V1"
log = get_logger("manifest")


def _file_ids(path: Path) -> list[str]:
    return [f["properties"]["fileID"] for f in json.loads(path.read_text())["features"]]


def _ymd(day: str) -> str:
    return day.replace("-", "")


def pick_gcov(gcov: list[str], track: str, day: str) -> str:
    hits = sorted(g for g in gcov if f"_{track}_" in g and f"_A_{_ymd(day)}T" in g)
    if not hits:
        raise ValueError(f"no GCOV for track {track} on {day} in the cached search")
    return hits[-1]  # highest product counter = latest reprocessing


def pick_gunw(gunw: list[str], track: str, a: str, b: str) -> str:
    hits = sorted(
        g for g in gunw if f"_{track}_" in g and f"_{_ymd(a)}T" in g and f"_{_ymd(b)}T" in g
    )
    if not hits:
        raise ValueError(f"no GUNW for track {track}, {a} → {b} in the cached search")
    return hits[-1]


def build_manifest(event: dict[str, Any], gcov: list[str], gunw: list[str]) -> Manifest:
    headline = next(r for r in event["reports"] if r["public"])
    story = {
        "region": "Nooken district, Jalal-Abad region",
        "country": "Kyrgyzstan",
        "event": {
            "date": event["date"],
            "label": "Mudflow from sais above Kochkor-Ata, about 19:30 local time",
            "source": headline["source"],
        },
        "facts": [],
        "story": {},
        "layers": [],
        "overlays": [],
        "rain": None,
        "point_extras": {},
        "exposure": None,
        "validation": None,
        "limitations": [],
    }
    points = [
        {
            "id": f"settlement-{i}",
            "name": s["names"][0],
            "lon": s["lon"],
            "lat": s["lat"],
            "note": "Settlement point from OpenStreetMap, not a measured flow location.",
        }
        for i, s in enumerate(event["settlements"])
        if s.get("lon") is not None
    ]
    sites = []
    for stack in event["stacks"]:
        if stack["sensor"] != "NISAR":
            continue
        track, days = stack["track"].split()[0], stack["dates"]
        sites.append(
            {
                "id": stack["id"],
                "name": f"Kochkor-Ata, NISAR track {stack['track']}",
                "change_type": "mudflow",
                "bbox": event["bbox_change"],
                "band": "L",
                # July 2026 exists only as PROVISIONAL (CRID P05023); one collection per stack
                "collection": PROVISIONAL_GCOV,
                "pair_collection": PROVISIONAL_GUNW,
                "granules": [pick_gcov(gcov, track, day) for day in days],
                "points_of_interest": points,
                "pairs": [pick_gunw(gunw, track, a, b) for a, b in pairwise(days)],
                "event_story": story,
            }
        )
    return Manifest.model_validate({"sites": sites})


def main() -> None:
    configure_logging()
    manifest = build_manifest(
        json.loads(EVENT_FILE.read_text()),
        _file_ids(SEARCH_DIR / "n_GCOV.json"),
        _file_ids(SEARCH_DIR / "n_GUNW.json"),
    )
    MANIFEST_PATH.write_text(manifest.model_dump_json(indent=2) + "\n")
    log.info("Wrote %s: %s", MANIFEST_PATH, [site.id for site in manifest.sites])


if __name__ == "__main__":
    main()
