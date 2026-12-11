"""Sentinel-1 C-band change from OPERA L2 RTC-S1 (NASA JPL, ASF DAAC): terrain-corrected
gamma-0 backscatter, 30 m, VV + VH, per burst.

    uv run --group pipeline python -m pipeline.opera_s1

The change bbox straddles two bursts of track 005 (IW2 and IW3), so both are read over the
bbox (COG range reads with the Earthdata token) and mosaicked on one UTM grid: the mean where
both have data. Only bursts with the same platform pairs are compared; 29.06 is Sentinel-1A
while the rest is Sentinel-1D, which the output says.
"""

import json
import os
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import ENV_FILE, REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.radar_zones import zone_change
from pipeline.remote_crop import load_earthdata_env
from pipeline.zones import WORLDCOVER, on_grid, strata

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
SEARCH_FILE = REPO_ROOT / "data" / "cache" / "search" / "opera.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
RAW_DIR = REPO_ROOT / "data" / "raw" / "s1"
OUT_DIR = REPO_ROOT / "data" / "derived" / "s1"
BURSTS = ("T005-009423-IW2", "T005-009423-IW3")
RES_M = 30.0
log = get_logger("s1")


def burst_urls(day: str) -> dict[str, dict[str, str]]:
    """burst id → {"VV": url, "VH": url, "mask": url, "platform": "S1D"} for one date."""
    features = json.loads(SEARCH_FILE.read_text())["features"]
    found: dict[str, dict[str, str]] = {}
    for f in features:
        name = f["properties"]["sceneName"]
        burst = next((b for b in BURSTS if b in name), None)
        if burst is None or f"_{day.replace('-', '')}T" not in name:
            continue
        urls = f["properties"].get("additionalUrls", [])
        entry = {
            pol: next(u for u in urls if u.endswith(f"_{pol}.tif")) for pol in ("VV", "VH", "mask")
        }
        found[burst] = entry | {"platform": name.split("_")[-3], "scene": name}
    if set(found) != set(BURSTS):
        raise LookupError(f"{day}: expected bursts {BURSTS}, found {sorted(found)}")
    return found


def signed_url(url: str, token: str) -> str:
    """ASF answers the token with a redirect to a short-lived signed URL. GDAL would send the
    token on to that host too, which refuses it, so the redirect is resolved here first."""
    import urllib.error
    import urllib.request

    class _Stop(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args: Any, **kwargs: Any) -> None:
            return None

    opener = urllib.request.build_opener(_Stop)
    # GET, not HEAD: an S3 signature is bound to the method it was issued for
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    try:
        opener.open(request, timeout=60)
    except urllib.error.HTTPError as err:
        if err.code in (301, 302, 303, 307, 308) and err.headers.get("Location"):
            return err.headers["Location"]
        raise
    return url


def target_grid(bbox: tuple[float, float, float, float], crs: str) -> tuple[Any, tuple[int, int]]:
    import rasterio
    from rasterio.warp import transform_bounds

    west, south, east, north = transform_bounds("EPSG:4326", crs, *bbox)
    west, north = np.floor(west / RES_M) * RES_M, np.ceil(north / RES_M) * RES_M
    width = int(np.ceil((east - west) / RES_M))
    height = int(np.ceil((north - south) / RES_M))
    return rasterio.Affine(RES_M, 0, west, 0, -RES_M, north), (height, width)


def read_date(day: str, bbox: tuple[float, float, float, float], cache: Path) -> dict[str, Any]:
    """VV and VH gamma-0 (linear) of both bursts mosaicked on one grid (cached .npz)."""
    import rasterio
    from rasterio.warp import Resampling, reproject

    path = cache / f"{day}.npz"
    if path.is_file():
        data = dict(np.load(path, allow_pickle=False))
        return data | {"meta": json.loads(str(data.pop("meta_json")))}
    bursts = burst_urls(day)
    token = os.environ["EARTHDATA_TOKEN"]
    env = rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR")
    out: dict[str, Any] = {}
    with env:
        with rasterio.open(signed_url(bursts[BURSTS[0]]["VV"], token)) as src:
            crs = src.crs.to_string()
        transform, shape = target_grid(bbox, crs)
        for pol in ("VV", "VH"):
            layers = []
            for burst in BURSTS:
                dst = np.full(shape, np.nan, "f4")
                with rasterio.open(signed_url(bursts[burst][pol], token)) as src:
                    reproject(
                        rasterio.band(src, 1),
                        dst,
                        dst_transform=transform,
                        dst_crs=crs,
                        src_nodata=src.nodata,
                        dst_nodata=np.nan,
                        resampling=Resampling.nearest,
                    )
                dst[dst <= 0] = np.nan
                layers.append(dst)
            out[pol] = np.nanmean(np.stack(layers), axis=0)
    meta = {
        "date": day,
        "crs": crs,
        "transform": list(transform)[:6],
        "scenes": [bursts[b]["scene"] for b in BURSTS],
        "platform": sorted({bursts[b]["platform"] for b in BURSTS}),
    }
    cache.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, VV=out["VV"], VH=out["VH"], meta_json=json.dumps(meta))
    return out | {"meta": meta}


def to_db(linear: NDArray[np.floating]) -> NDArray[np.floating]:
    with np.errstate(divide="ignore", invalid="ignore"):
        return 10 * np.log10(linear)


def run(
    config: dict[str, Any], event: dict[str, Any], raw_dir: Path, out_dir: Path, terrain_dir: Path
) -> dict[str, Any]:
    bbox = tuple(event["bbox_change"])
    stack = next(s for s in event["stacks"] if s["id"] == "kochkor-ata-s1-t005")
    scenes = {day: read_date(day, bbox, raw_dir) for day in stack["dates"]}
    first = next(iter(scenes.values()))
    meta, shape = first["meta"], first["VV"].shape
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    names = {sai["label"]: name for name, sai in terrain["sais"].items()}
    masks = strata(
        on_grid(terrain_dir / "corridors.tif", meta, shape),
        on_grid(terrain_dir / "bands.tif", meta, shape),
        on_grid("/vsicurl/" + WORLDCOVER, meta, shape),
        names,
    )
    d = stack["dates"]
    before, after = stack["event_pair"]
    pairs = {
        "control_before": (d[0], d[1]),
        "event": (before, after),
        "control_after": (d[2], d[3]),
    }
    threshold = config["radar"]["change_threshold_db"]
    result: dict[str, Any] = {
        "product": "OPERA L2 RTC-S1 v1.0, gamma-0, 30 m",
        "threshold_db": threshold,
        "scenes": {day: s["meta"] for day, s in scenes.items()},
        "pairs": {},
    }
    for role, (a, b) in pairs.items():
        result["pairs"][role] = {
            "from": a,
            "to": b,
            "platforms": sorted(
                set(scenes[a]["meta"]["platform"]) | set(scenes[b]["meta"]["platform"])
            ),
        }
        for pol in ("VV", "VH"):
            result["pairs"][role][pol] = zone_change(
                to_db(scenes[a][pol]), to_db(scenes[b][pol]), masks, threshold
            )
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "s1-change.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    load_earthdata_env(ENV_FILE, os.environ)
    run(
        json.loads(CONFIG_FILE.read_text()),
        json.loads(EVENT_FILE.read_text()),
        RAW_DIR,
        OUT_DIR,
        TERRAIN_DIR,
    )
    log.info("Wrote %s", OUT_DIR / "s1-change.json")


if __name__ == "__main__":
    main()
