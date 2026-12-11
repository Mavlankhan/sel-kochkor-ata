"""What lies in each sai corridor, in its reference bands and elsewhere: OpenStreetMap buildings
(by centroid) and roads (length), from one cached Overpass answer.

    uv run --group pipeline python -m pipeline.exposure_zones

OSM is incomplete and a building outline is not a household: these counts are an order of
magnitude to set beside the MChS numbers, never "houses flooded". Corridors come from the DEM
(pipeline.terrain), i.e. where the terrain sends water, not where the flow went."""

import json
import math
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

OSM_FILE = REPO_ROOT / "data" / "cache" / "osm" / "buildings-roads-change-bbox.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
OUT_DIR = REPO_ROOT / "data" / "derived" / "exposure"
log = get_logger("exposure")


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    (lon1, lat1), (lon2, lat2) = a, b
    p1, p2 = math.radians(lat1), math.radians(lat2)
    h = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 2 * 6371.0 * math.asin(math.sqrt(h))


def zone_of(
    lon: float,
    lat: float,
    corridors: np.ndarray,
    bands: np.ndarray,
    transform: Any,
    names: dict[int, str],
) -> str:
    col, row = ~transform * (lon, lat)
    r, c = int(row), int(col)
    if not (0 <= r < corridors.shape[0] and 0 <= c < corridors.shape[1]):
        return "outside_area"
    if corridors[r, c]:
        return f"corridor_{names[int(corridors[r, c])]}"
    if bands[r, c]:
        return f"band_{names[int(bands[r, c])]}"
    return "elsewhere"


def count(
    osm: dict[str, Any],
    corridors: np.ndarray,
    bands: np.ndarray,
    transform: Any,
    names: dict[int, str],
) -> dict[str, dict[str, float]]:
    zones = ["elsewhere"] + [f"{k}_{n}" for n in names.values() for k in ("corridor", "band")]
    out: dict[str, dict[str, float]] = {z: {"buildings": 0, "roads_km": 0.0} for z in zones}
    for el in osm["elements"]:
        geom = [(p["lon"], p["lat"]) for p in el.get("geometry", [])]
        if not geom:
            continue
        tags = el.get("tags", {})
        if "building" in tags:
            lon = sum(p[0] for p in geom) / len(geom)
            lat = sum(p[1] for p in geom) / len(geom)
            z = zone_of(lon, lat, corridors, bands, transform, names)
            if z in out:
                out[z]["buildings"] += 1
        elif "highway" in tags:
            for a, b in zip(geom, geom[1:], strict=False):
                mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                z = zone_of(*mid, corridors, bands, transform, names)
                if z in out:
                    out[z]["roads_km"] += haversine_km(a, b)
    for z in out.values():
        z["roads_km"] = round(z["roads_km"], 2)
    return out


def run(osm_file: Path, terrain_dir: Path, out_dir: Path) -> dict[str, Any]:
    import rasterio

    with rasterio.open(terrain_dir / "corridors.tif") as src:
        corridors, transform = src.read(1), src.transform
    with rasterio.open(terrain_dir / "bands.tif") as src:
        bands = src.read(1)
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    names = {sai["label"]: name for name, sai in terrain["sais"].items()}
    osm = json.loads(osm_file.read_text())
    result = {
        "source": "OpenStreetMap contributors (ODbL), Overpass answer of "
        + osm.get("osm3s", {}).get("timestamp_osm_base", "?"),
        "method": "building centroid / road segment midpoint inside a zone from pipeline.terrain",
        "zones": count(osm, corridors, bands, transform, names),
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "exposure-zones.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    result = run(OSM_FILE, TERRAIN_DIR, OUT_DIR)
    for zone, v in result["zones"].items():
        log.info("%-12s %5d buildings %6.2f km roads", zone, v["buildings"], v["roads_km"])


if __name__ == "__main__":
    main()
