"""Sentinel-2 L2A before/after the event, measured inside the sai corridors and outside them,
for the pair across the event and for a control pair without it.

    uv run --group pipeline python -m pipeline.sentinel2

Scenes come from Earth Search (Element 84, no key): COG windows over the change bbox only.
Reflectance = DN / 10000 (L2A, processing baseline ≥ 04.00 adds an offset of -1000, removed
here when the item says so). Clouds, shadows and cirrus come from the SCL band.

A pixel "brightened" when the mean visible reflectance rose by more than the configured
threshold; "lost vegetation" when NDVI fell by more than its threshold. Fresh mud and silt
are usually brighter than gardens and fields, but so are a harvested field or a dried channel
bed: that is why the control pair matters. Thresholds: data/config/analysis.json → optical.
"""

import json
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

STAC = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{}"
CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
RAW_DIR = REPO_ROOT / "data" / "raw" / "s2"
OUT_DIR = REPO_ROOT / "data" / "derived" / "s2"
TILE = "43TBF"
BANDS = ("blue", "green", "red", "nir", "scl")
CLOUDY_SCL = (3, 8, 9, 10)  # cloud shadow, cloud medium/high probability, thin cirrus
log = get_logger("s2")

Array = NDArray[np.floating]


def item_id(day: str, tile: str = TILE) -> str:
    """Earth Search id for a date; the platform letter is looked up from the cached search."""
    search = json.loads((REPO_ROOT / "data" / "cache" / "search" / "s2.json").read_text())
    ids = [f["id"] for f in search["features"] if f"_{tile}_{day.replace('-', '')}_" in f["id"]]
    if len(ids) != 1:
        raise LookupError(f"expected one S2 item for {tile} on {day}, found {ids}")
    return ids[0]


def read_scene(day: str, bbox: tuple[float, float, float, float], cache: Path) -> dict[str, Any]:
    """Reflectance bands + SCL on the scene's own 10 m UTM grid, cropped to bbox (cached .npz)."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.warp import transform_bounds
    from rasterio.windows import from_bounds

    path = cache / f"{day}.npz"
    if path.is_file():
        data = dict(np.load(path, allow_pickle=False))
        return data | {"meta": json.loads(str(data.pop("meta_json")))}
    item = json.load(urllib.request.urlopen(STAC.format(item_id(day)), timeout=120))
    offset = item["properties"].get("earthsearch:boa_offset_applied", False)
    # The 10 m blue band fixes the grid; every other band (SCL is 20 m) is read onto it.
    with rasterio.open(item["assets"]["blue"]["href"]) as src:
        crs = src.crs.to_string()
        west, south, east, north = transform_bounds("EPSG:4326", src.crs, *bbox)
        window = from_bounds(west, south, east, north, src.transform)
        grid = src.window_transform(window)
    shape = (int(round(window.height)), int(round(window.width)))
    left, top = grid.c, grid.f
    right, bottom = left + grid.a * shape[1], top + grid.e * shape[0]
    out: dict[str, Any] = {}
    for band in BANDS:
        with rasterio.open(item["assets"][band]["href"]) as src:
            resampling = Resampling.nearest if band == "scl" else Resampling.bilinear
            out[band] = src.read(
                1,
                window=from_bounds(left, bottom, right, top, src.transform),
                out_shape=shape,
                boundless=True,
                fill_value=0,
                resampling=resampling,
            )
    meta = {
        "id": item["id"],
        "datetime": item["properties"]["datetime"],
        "crs": crs,
        "transform": list(grid)[:6],
        "boa_offset_applied": bool(offset),
        "tile_cloud_pct": item["properties"].get("eo:cloud_cover"),
    }
    cache.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, **{k: v for k, v in out.items()}, meta_json=json.dumps(meta))
    return out | {"meta": meta}


def reflectance(dn: NDArray[Any], offset_applied: bool) -> Array:
    """L2A DN → reflectance. Baseline ≥ 04.00 stores DN = 10000·ρ + 1000 unless the offset was
    already removed by the distributor (Earth Search says so per item)."""
    r = dn.astype("f8")
    r[dn == 0] = np.nan
    return (r if offset_applied else r - 1000.0) / 10000.0


def indices(scene: dict[str, Any]) -> tuple[Array, Array, NDArray[np.bool_]]:
    off = bool(scene["meta"]["boa_offset_applied"])
    blue, green, red, nir = (reflectance(scene[b], off) for b in ("blue", "green", "red", "nir"))
    visible = (blue + green + red) / 3
    ndvi = (nir - red) / (nir + red)
    clear = ~np.isin(scene["scl"], CLOUDY_SCL) & (scene["scl"] != 0) & np.isfinite(visible)
    return visible, ndvi, clear


def zones_on_grid(
    meta: dict[str, Any], shape: tuple[int, int], terrain_dir: Path
) -> NDArray[np.uint8]:
    """Corridor labels (0 = outside every corridor) resampled onto the S2 grid."""
    import rasterio
    from rasterio.warp import Resampling, reproject

    labels = np.zeros(shape, np.uint8)
    with rasterio.open(terrain_dir / "corridors.tif") as src:
        reproject(
            src.read(1),
            labels,
            src_transform=src.transform,
            src_crs=src.crs,
            dst_transform=rasterio.Affine(*meta["transform"]),
            dst_crs=meta["crs"],
            resampling=Resampling.nearest,
        )
    return labels


def pair_stats(
    before: dict[str, Any],
    after: dict[str, Any],
    zones: NDArray[np.uint8],
    names: dict[int, str],
    bright_thr: float,
    ndvi_thr: float,
) -> dict[str, Any]:
    vis_a, ndvi_a, clear_a = indices(before)
    vis_b, ndvi_b, clear_b = indices(after)
    ok = clear_a & clear_b
    brightened = (vis_b - vis_a) > bright_thr
    greener_lost = (ndvi_a - ndvi_b) > ndvi_thr
    stats: dict[str, Any] = {"clear_pct": round(float(100 * ok.mean()), 1), "zones": {}}
    for label, name in {0: "outside", **names}.items():
        m = ok & (zones == label)
        n = int(m.sum())
        stats["zones"][name] = {
            "pixels": n,
            "brightened_pct": round(float(100 * brightened[m].mean()), 2) if n else None,
            "ndvi_drop_pct": round(float(100 * greener_lost[m].mean()), 2) if n else None,
            "median_visible_change": round(float(np.median((vis_b - vis_a)[m])), 4) if n else None,
        }
    return stats


def run(
    config: dict[str, Any], event: dict[str, Any], raw_dir: Path, out_dir: Path, terrain_dir: Path
) -> dict[str, Any]:
    opt = config["optical"]
    bbox = tuple(event["bbox_change"])
    stack = next(s for s in event["stacks"] if s["id"] == "kochkor-ata-s2")
    scenes = {day: read_scene(day, bbox, raw_dir) for day in stack["dates"]}
    first = next(iter(scenes.values()))
    zones = zones_on_grid(first["meta"], first["blue"].shape, terrain_dir)
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    names = {sai["label"]: f"corridor_{name}" for name, sai in terrain["sais"].items()}
    before, after = stack["event_pair"]
    # control = no event; morning = up to 13.07 06:08 UTC, ~7 h before the flow (brackets the time)
    pairs = {
        "event": (before, after),
        "control": ("2026-07-06", "2026-07-11"),
        "morning_of_event": ("2026-07-11", "2026-07-13"),
    }
    result: dict[str, Any] = {
        "thresholds": {k: opt[k] for k in ("brightening_threshold", "ndvi_drop_threshold")},
        "scenes": {
            d: s["meta"] | {"area_cloud_pct": round(float(100 * (1 - indices(s)[2].mean())), 1)}
            for d, s in scenes.items()
        },
        "pairs": {},
    }
    for role, (a, b) in pairs.items():
        result["pairs"][role] = {"from": a, "to": b} | pair_stats(
            scenes[a],
            scenes[b],
            zones,
            names,
            opt["brightening_threshold"],
            opt["ndvi_drop_threshold"],
        )
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "s2-change.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    result = run(
        json.loads(CONFIG_FILE.read_text()),
        json.loads(EVENT_FILE.read_text()),
        RAW_DIR,
        OUT_DIR,
        TERRAIN_DIR,
    )
    log.info("%s", json.dumps(result["pairs"], indent=1))


if __name__ == "__main__":
    main()
