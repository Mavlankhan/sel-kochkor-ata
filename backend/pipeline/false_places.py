"""Two more placement checks, same idea as pipeline.false_corridors (move the real shape to
random translations, compare the statistic):

1. Kurulush: NISAR coherence drop (event pair minus pair before) over the whole village's
   built-up land, against equally shaped patches of built-up land elsewhere in the change
   area (outside Kurulush and outside every sai corridor).
2. The main road (OSM trunk ЭМ-04) through Kochkor-Ata outside the sai corridors: Sentinel-2
   brightening, event pair minus the pair without the event, against the same band shape at
   random positions (outside the corridors).

    uv run --group pipeline python -m pipeline.false_places

The change area is only ~12 x 12 km, so "elsewhere" means within it, not the whole district.
"""

import functools
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.false_corridors import drop, load_pair, shifted
from pipeline.sentinel2 import RAW_DIR as S2_RAW
from pipeline.sentinel2 import indices, read_scene
from pipeline.zones import WORLDCOVER, on_grid

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
SETTLEMENTS_TIF = REPO_ROOT / "data" / "derived" / "settlements" / "settlements.tif"
OSM_FILE = REPO_ROOT / "data" / "cache" / "osm" / "buildings-roads-change-bbox.json"
OUT_DIR = REPO_ROOT / "data" / "derived" / "false-places"
KURULUSH_LABEL = (
    3  # settlements.tif labels are the sorted names: Бостон, Кочкор-Ата, Курулуш, Момбеков
)
BUILT_UP = 50
PLACEMENTS = 100
MAX_SHIFT_M = 5000.0
MIN_SHARE = 0.5
SEED = 20260714
ROAD_REF = "ЭМ-04"
ROAD_HALF_WIDTH_PX = 2  # ±20 m on the 10 m Sentinel-2 grid
log = get_logger("false-places")

Mask = NDArray[np.bool_]
Stat = Callable[[Mask], float]


def placements(
    real: Mask,
    shape_mask: Mask,
    allowed: Mask,
    stat: Stat,
    cell_m: float,
    rng: np.random.Generator,
    min_offset_m: float,
) -> dict[str, Any]:
    """Statistic for the real mask and for `shape_mask` moved to random translations (kept only
    where it covers ≥ MIN_SHARE of the real pixel count inside `allowed`)."""
    observed = stat(real)
    max_px = int(MAX_SHIFT_M / cell_m)
    values: list[float] = []
    tries = 0
    while len(values) < PLACEMENTS and tries < 100 * PLACEMENTS:
        tries += 1
        dr, dc = (int(v) for v in rng.integers(-max_px, max_px + 1, size=2))
        if np.hypot(dr, dc) * cell_m < min_offset_m:
            continue
        m = shifted(shape_mask, dr, dc) & allowed
        if m.sum() < MIN_SHARE * real.sum():
            continue
        values.append(stat(m))
    arr = np.array(values)
    return {
        "observed": round(observed, 3),
        "real_pixels": int(real.sum()),
        "placements": len(values),
        "tries": tries,
        "share_at_least_as_extreme": round(float((arr <= observed).mean()), 3) if values else None,
        "placement_median": round(float(np.median(arr)), 3) if values else None,
        "placement_p5_p95": [round(float(np.percentile(arr, q)), 3) for q in (5, 95)]
        if values
        else None,
    }


def kurulush(event: dict[str, Any], rng: np.random.Generator) -> dict[str, Any]:
    out = {}
    for stack in (s for s in event["stacks"] if s["sensor"] == "NISAR"):
        d = stack["dates"]
        i = d.index(stack["event_pair"][0])
        before, meta = load_pair(stack["id"], d[i - 1], d[i])
        during, _ = load_pair(stack["id"], d[i], d[i + 1])
        shape = before.shape
        built = on_grid("/vsicurl/" + WORLDCOVER, meta, shape) == BUILT_UP
        village = on_grid(SETTLEMENTS_TIF, meta, shape) == KURULUSH_LABEL
        corridors = on_grid(TERRAIN_DIR / "corridors.tif", meta, shape) > 0
        real = village & built
        allowed = built & ~village & ~corridors
        res = placements(
            real,
            village,
            allowed,
            functools.partial(drop, before, during),
            abs(meta["transform"][0]),
            rng,
            min_offset_m=1500,
        )
        out[stack["id"]] = {"pair_before": [d[i - 1], d[i]], "pair_event": [d[i], d[i + 1]]} | res
    return out


def road_mask(meta: dict[str, Any], shape: tuple[int, int]) -> Mask:
    from rasterio import Affine
    from rasterio.features import rasterize
    from rasterio.warp import transform
    from scipy.ndimage import binary_dilation

    osm = json.loads(OSM_FILE.read_text())
    lines = []
    for el in osm["elements"]:
        tags = el.get("tags", {})
        if tags.get("highway") == "trunk" and ROAD_REF in tags.get("ref", ""):
            lons = [p["lon"] for p in el["geometry"]]
            lats = [p["lat"] for p in el["geometry"]]
            projected = transform("EPSG:4326", meta["crs"], lons, lats)
            xs, ys = projected[0], projected[1]
            lines.append({"type": "LineString", "coordinates": list(zip(xs, ys, strict=True))})
    raster = rasterize(
        ((g, 1) for g in lines),
        out_shape=shape,
        transform=Affine(*meta["transform"]),
        all_touched=True,
        dtype="uint8",
    )
    lines_px = np.asarray(raster) > 0
    return np.asarray(binary_dilation(lines_px, iterations=ROAD_HALF_WIDTH_PX), dtype=bool)


def road(event: dict[str, Any], config: dict[str, Any], rng: np.random.Generator) -> dict[str, Any]:
    bbox = tuple(event["bbox_change"])
    scenes = {d: read_scene(d, bbox, S2_RAW) for d in ("2026-07-06", "2026-07-11", "2026-07-16")}
    meta, shape = scenes["2026-07-11"]["meta"], scenes["2026-07-11"]["blue"].shape
    thr = config["optical"]["brightening_threshold"]
    v06, _, c06 = indices(scenes["2026-07-06"])
    v11, _, c11 = indices(scenes["2026-07-11"])
    v16, _, c16 = indices(scenes["2026-07-16"])
    ok = c06 & c11 & c16
    event_bright = (v16 - v11) > thr
    control_bright = (v11 - v06) > thr
    corridors = on_grid(TERRAIN_DIR / "corridors.tif", meta, shape) > 0
    town = on_grid(SETTLEMENTS_TIF, meta, shape) == 2  # Кочкор-Ата

    def stat(m: Mask) -> float:
        mm = m & ok
        # negative = more brightening across the event than without it (same sign as a drop)
        return (
            -float(100 * (event_bright[mm].mean() - control_bright[mm].mean())) if mm.any() else 0.0
        )

    band = road_mask(meta, shape) & ~corridors
    real = band & town
    res = placements(
        real, real, ok & ~corridors & ~band, stat, abs(meta["transform"][0]), rng, min_offset_m=300
    )
    mm = real & ok
    res |= {
        "road": f"OSM trunk {ROAD_REF}, ±{ROAD_HALF_WIDTH_PX * 10} m, inside Kochkor-Ata, "
        "outside sai corridors",
        "event_brightened_pct": round(float(100 * event_bright[mm].mean()), 2),
        "control_brightened_pct": round(float(100 * control_bright[mm].mean()), 2),
        "note": "statistic = -(event % - control %); lower = stronger brightening across the event",
    }
    return res


def run(event: dict[str, Any], config: dict[str, Any], out_dir: Path) -> dict[str, Any]:
    rng = np.random.default_rng(SEED)
    result = {
        "seed": SEED,
        "max_shift_m": MAX_SHIFT_M,
        "min_share": MIN_SHARE,
        "area": "the change bbox only (~12 x 12 km), not the whole district",
        "kurulush_coherence": kurulush(event, rng),
        "main_road_s2": road(event, config, rng),
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "false-places.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    )
    return result


def main() -> None:
    configure_logging()
    result = run(json.loads(EVENT_FILE.read_text()), json.loads(CONFIG_FILE.read_text()), OUT_DIR)
    log.info("%s", json.dumps(result, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
