"""Sentinel-2 map layers for the website: true colour before/after and the mask of built-up
pixels that brightened across the event, warped to Web Mercator with their four corners for a
MapLibre image source.

    uv run --group pipeline python -m pipeline.s2_layers     # writes data/web/layers/s2/

Same scenes, threshold and land cover as pipeline.sentinel2 (cached .npz, no new download).
"""

import json
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray
from PIL import Image

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.sentinel2 import RAW_DIR, indices, read_scene, reflectance
from pipeline.zones import WORLDCOVER, on_grid

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
OUT_DIR = REPO_ROOT / "data" / "web" / "layers" / "s2"
SIGNAL_RGBA = (194, 65, 12, 255)  # --signal in docs/design/tokens.css
BUILT_UP = 50
log = get_logger("s2-layers")


def true_colour(scene: dict[str, Any]) -> NDArray[np.uint8]:
    off = bool(scene["meta"]["boa_offset_applied"])
    rgb = np.dstack([reflectance(scene[b], off) for b in ("red", "green", "blue")])
    rgb = np.clip((np.nan_to_num(rgb) / 0.30) ** (1 / 1.6), 0, 1)  # stretch for bright dry land
    return (rgb * 255).astype(np.uint8)


def to_mercator(
    bands: NDArray[Any], meta: dict[str, Any], nearest: bool
) -> tuple[NDArray[Any], list[list[float]]]:
    """(rows, cols, channels) on the scene's UTM grid → same on EPSG:3857, plus lon/lat corners
    [top-left, top-right, bottom-right, bottom-left] for MapLibre."""
    import rasterio
    from rasterio.warp import Resampling, calculate_default_transform, reproject, transform

    h, w, c = bands.shape
    src_t = rasterio.Affine(*meta["transform"])
    left, top = src_t.c, src_t.f
    right, bottom = left + src_t.a * w, top + src_t.e * h
    dst_t, dw_opt, dh_opt = calculate_default_transform(
        meta["crs"], "EPSG:3857", w, h, left, bottom, right, top
    )
    if dst_t is None or dw_opt is None or dh_opt is None:
        raise ValueError("could not compute the Web Mercator grid")
    dw, dh = int(dw_opt), int(dh_opt)
    out = np.zeros((dh, dw, c), bands.dtype)
    for i in range(c):
        reproject(
            bands[..., i],
            out[..., i],
            src_transform=src_t,
            src_crs=meta["crs"],
            dst_transform=dst_t,
            dst_crs="EPSG:3857",
            resampling=Resampling.nearest if nearest else Resampling.bilinear,
        )
    xs = [dst_t.c, dst_t.c + dst_t.a * dw]
    ys = [dst_t.f, dst_t.f + dst_t.e * dh]
    lon, lat = transform(
        "EPSG:3857", "EPSG:4326", [xs[0], xs[1], xs[1], xs[0]], [ys[0], ys[0], ys[1], ys[1]]
    )[:2]
    corners = [[round(x, 6), round(y, 6)] for x, y in zip(lon, lat, strict=True)]
    return out, corners


def run(config: dict[str, Any], event: dict[str, Any], out_dir: Path) -> dict[str, Any]:
    bbox = tuple(event["bbox_change"])
    stack = next(s for s in event["stacks"] if s["id"] == "kochkor-ata-s2")
    before, after = stack["event_pair"]
    scenes = {d: read_scene(d, bbox, RAW_DIR) for d in (before, after)}
    meta, shape = scenes[after]["meta"], scenes[after]["blue"].shape
    out_dir.mkdir(parents=True, exist_ok=True)
    layers: dict[str, Any] = {}
    corners: list[list[float]] = []
    for day, scene in scenes.items():
        img, corners = to_mercator(true_colour(scene), meta, nearest=False)
        Image.fromarray(img).save(out_dir / f"{day}.jpg", quality=86, optimize=True)
        layers[day] = {"file": f"layers/s2/{day}.jpg", "scene": scene["meta"]["id"]}
    va, _, ca = indices(scenes[before])
    vb, _, cb = indices(scenes[after])
    built = on_grid("/vsicurl/" + WORLDCOVER, meta, shape) == BUILT_UP
    thr = config["optical"]["brightening_threshold"]
    mask = ca & cb & built & ((vb - va) > thr)
    rgba = np.zeros((*shape, 4), np.uint8)
    rgba[mask] = SIGNAL_RGBA
    warped, _ = to_mercator(rgba, meta, nearest=True)
    Image.fromarray(warped).save(out_dir / "brightened-built-up.png", optimize=True)
    layers["brightened_built_up"] = {
        "file": "layers/s2/brightened-built-up.png",
        "from": before,
        "to": after,
        "threshold": thr,
        "rule": "built-up (ESA WorldCover 2021) and mean visible reflectance rose by more than "
        "the threshold",
    }
    index = {
        "corners": corners,
        "source": "Sentinel-2 L2A (ESA Copernicus) via Earth Search",
        "layers": layers,
    }
    (out_dir / "index.json").write_text(json.dumps(index, indent=2) + "\n")
    return index


def main() -> None:
    configure_logging()
    run(json.loads(CONFIG_FILE.read_text()), json.loads(EVENT_FILE.read_text()), OUT_DIR)
    log.info("Wrote %s", OUT_DIR)


if __name__ == "__main__":
    main()
