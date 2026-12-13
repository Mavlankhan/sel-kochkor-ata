"""Map layers for the analysis screen, written to data/web/analysis/ (no new analysis: geometry
of things the pipeline already computed):

- channels.geojson: each sai's main D8 channel (upstream area ≥ the corridor threshold), from
  where it starts down to the south edge of the change area — where the terrain sends water;
- buildings.geojson: OpenStreetMap building outlines in the change area (the cached Overpass
  answer used by pipeline.exposure_zones);
- false-corridors.geojson: the 100 copies of corridor A per NISAR track at the positions
  pipeline.false_corridors drew (shifted in the track's own grid CRS), with each copy's
  coherence drop, plus the real corridor.

    uv run --group pipeline python -m pipeline.map_layers
"""

import json
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.terrain import STEP, read_dem, route, snap

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
WEB = REPO_ROOT / "data" / "web"
OUT = WEB / "analysis"
OSM_FILE = REPO_ROOT / "data" / "cache" / "osm" / "buildings-roads-change-bbox.json"
FALSE_FILE = REPO_ROOT / "data" / "derived" / "false-corridors" / "false-corridors.json"
SIMPLIFY_M = 15.0  # outline of the corridor copies: drawing only, the statistic used the raster
DIGITS = 5  # ≈ 1 m
log = get_logger("map-layers")


def _round(coords: Any) -> Any:
    if isinstance(coords[0], (int, float)):
        return [round(float(coords[0]), DIGITS), round(float(coords[1]), DIGITS)]
    return [_round(c) for c in coords]


def channels(config: dict[str, Any], event: dict[str, Any]) -> dict[str, Any]:
    cfg = config["terrain"]
    dem, transform = read_dem(
        tuple(event["bbox_relief"]), REPO_ROOT / "data/raw/terrain/dem_relief.tif"
    )
    flow = route(
        dem, (transform.a, transform.b, transform.c, transform.d, transform.e, transform.f)
    )
    h, w = flow.fdir.shape
    south = event["bbox_change"][1]
    features = []
    for name in sorted(cfg["outlets"]):
        outlet = cfg["outlets"][name]
        r, c = snap(flow, outlet["lon"], outlet["lat"])
        up = [(r, c)]
        while True:  # up the biggest tributary while it is still a channel
            best = None
            for code, (dr, dc) in STEP.items():
                rr, cc = up[-1][0] - dr, up[-1][1] - dc
                inflow = 0 <= rr < h and 0 <= cc < w and flow.fdir[rr, cc] == code
                if inflow and (best is None or flow.acc_km2[rr, cc] > flow.acc_km2[best]):
                    best = (rr, cc)
            if best is None or flow.acc_km2[best] < cfg["corridor_min_area_km2"]:
                break
            up.append(best)
        cells = up[::-1]
        rr, cc = r, c
        while (step := STEP.get(int(flow.fdir[rr, cc]))) is not None:
            rr, cc = rr + step[0], cc + step[1]
            if not (0 <= rr < h and 0 <= cc < w) or flow.lonlat(rr, cc)[1] < south:
                break
            cells.append((rr, cc))
        line = [list(flow.lonlat(*rc)) for rc in cells]
        features.append(
            {
                "type": "Feature",
                "properties": {"sai": name},
                "geometry": {"type": "LineString", "coordinates": _round(line)},
            }
        )
    return {
        "type": "FeatureCollection",
        "what": "main D8 channel of each sai from the Copernicus DEM: where the terrain sends "
        "water, not where the mudflow went",
        "features": features,
    }


def buildings(osm_file: Path) -> dict[str, Any]:
    ways = json.loads(osm_file.read_text())["elements"]
    features = []
    for e in ways:
        geom = e.get("geometry") or []
        if "building" not in e.get("tags", {}) or len(geom) < 4:
            continue
        ring = [[p["lon"], p["lat"]] for p in geom]
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        features.append(
            {
                "type": "Feature",
                "properties": {},
                "geometry": {"type": "Polygon", "coordinates": _round([ring])},
            }
        )
    return {
        "type": "FeatureCollection",
        "source": "OpenStreetMap (ODbL), cached Overpass answer",
        "features": features,
    }


def _simplify(ring: list[list[float]], tol: float) -> list[list[float]]:
    """Douglas-Peucker on one ring (projected metres); keeps the ring closed."""
    if len(ring) < 5:
        return ring
    pts = np.asarray(ring, float)
    keep = np.zeros(len(pts), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        ab = b - a
        n = float(np.hypot(*ab))
        seg = pts[i + 1 : j] - a
        d = (
            np.abs(ab[0] * seg[:, 1] - ab[1] * seg[:, 0]) / n
            if n > 0
            else np.hypot(seg[:, 0], seg[:, 1])
        )
        k = int(d.argmax())
        if d[k] > tol:
            keep[i + 1 + k] = True
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    out = pts[keep].tolist()
    return out if len(out) >= 4 else ring


def _map_rings(geom: dict[str, Any], fn: Any) -> dict[str, Any]:
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    return {"type": "MultiPolygon", "coordinates": [[fn(r) for r in poly] for poly in polys]}


def false_copies(false_file: Path, corridors_file: Path) -> dict[str, Any]:
    from rasterio.warp import transform_geom

    result = json.loads(false_file.read_text())
    real = next(
        f["geometry"]
        for f in json.loads(corridors_file.read_text())["features"]
        if f["properties"]["sai"] == "A"
    )
    features = [{"type": "Feature", "properties": {"kind": "real"}, "geometry": real}]
    for stack, r in result["stacks"].items():
        local = _map_rings(
            transform_geom("EPSG:4326", r["crs"], real), lambda ring: _simplify(ring, SIMPLIFY_M)
        )
        for i, p in enumerate(r["positions"]):
            moved = _map_rings(
                local, lambda ring, p=p: [[x + p["east_m"], y + p["north_m"]] for x, y in ring]
            )
            features.append(
                {
                    "type": "Feature",
                    "properties": {
                        "kind": "copy",
                        "stack": stack,
                        "n": i + 1,
                        "drop": p["drop"],
                        "as_low": p["drop"] <= r["observed_drop"],
                    },
                    "geometry": transform_geom(r["crs"], "EPSG:4326", moved),
                }
            )
    for f in features:
        g = json.loads(json.dumps(f["geometry"]))  # plain lists (no tuples)
        f["geometry"] = {"type": g["type"], "coordinates": _round(g["coordinates"])}
    return {
        "type": "FeatureCollection",
        "what": "corridor A and its copies at the random positions of pipeline.false_corridors "
        f"(outline simplified to {SIMPLIFY_M:g} m for drawing; the test used the raster)",
        "features": features,
    }


def run(out: Path) -> dict[str, int]:
    config = json.loads(CONFIG_FILE.read_text())
    event = json.loads(EVENT_FILE.read_text())
    layers = {
        "channels.geojson": channels(config, event),
        "buildings.geojson": buildings(OSM_FILE),
        "false-corridors.geojson": false_copies(FALSE_FILE, out / "corridors.geojson"),
    }
    sizes = {}
    for name, fc in layers.items():
        text = json.dumps(fc, ensure_ascii=False, separators=(",", ":")) + "\n"
        (out / name).write_text(text)
        sizes[name] = len(text)
    return sizes


def main() -> None:
    configure_logging()
    log.info("map layers (bytes): %s", run(OUT))


if __name__ == "__main__":
    main()
