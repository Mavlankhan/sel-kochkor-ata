"""Terrain for the event: flow paths, the catchments of the sais that reach the villages, and
"corridors" (a buffer around each sai's channel inside the change area) and "bands" (rings
300-600 m from the channel: the same kind of ground beside the channel, used as reference).

    uv run --group pipeline python -m pipeline.terrain

Copernicus DEM GLO-30 (1 arc-second) over the relief bbox, read from the public COG tiles on
AWS (range reads, cached in data/raw/terrain/). pysheds fills pits and depressions, resolves
flats and routes flow with D8. Every threshold comes from data/config/analysis.json.

Limits: D8 on a 30 m DEM cannot settle where water goes on the flat alluvial fan below the
foothills; there a few metres of street, canal or wall decide. Catchments upstream agree with
an independent D8 (IoU 0.97-0.98, scripts/stage1/compare_pysheds.py); the eastern sai's route
across the fan does not (about 1.2 km apart). Corridors show where the DEM sends water, not
where the flow went.
"""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
RAW_DIR = REPO_ROOT / "data" / "raw" / "terrain"
OUT_DIR = REPO_ROOT / "data" / "derived" / "terrain"
DEM_TILE = (
    "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM/"
    "Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM.tif"
)
# pysheds' default D8 codes: N, NE, E, SE, S, SW, W, NW
STEP = {
    64: (-1, 0),
    128: (-1, 1),
    1: (0, 1),
    2: (1, 1),
    4: (1, 0),
    8: (1, -1),
    16: (0, -1),
    32: (-1, -1),
}
log = get_logger("terrain")

Grid2D = NDArray[np.floating]
Mask = NDArray[np.bool_]


@dataclass(frozen=True)
class Flow:
    dem: Grid2D  # conditioned heights (m)
    fdir: NDArray[np.integer]  # D8 code per cell
    acc_km2: Grid2D  # upstream area per cell
    transform: tuple[float, float, float, float, float, float]  # affine a, b, c, d, e, f

    def rc(self, lon: float, lat: float) -> tuple[int, int]:
        a, _, c, _, e, f = self.transform
        return int((lat - f) / e), int((lon - c) / a)

    def lonlat(self, row: int, col: int) -> tuple[float, float]:
        a, _, c, _, e, f = self.transform
        return c + (col + 0.5) * a, f + (row + 0.5) * e


def cell_area_km2(transform: tuple[float, ...], lat: float) -> float:
    a, e = transform[0], transform[4]
    return abs(a * 111.32 * np.cos(np.radians(lat))) * abs(e * 111.32)


def route(dem: Grid2D, transform: tuple[float, float, float, float, float, float]) -> Flow:
    """pysheds D8 routing on a geographic grid. dem is (rows, cols), north up."""
    from affine import Affine
    from pysheds.sview import Raster, ViewFinder

    nodata = -32767  # pysheds types nodata as int; the DEM window has no gaps in practice
    view = ViewFinder(affine=Affine(*transform), shape=dem.shape, nodata=nodata)
    from pysheds.grid import Grid

    grid = Grid(viewfinder=view)
    raster = Raster(np.where(np.isfinite(dem), dem, nodata).astype("f8"), viewfinder=view)
    filled = grid.resolve_flats(grid.fill_depressions(grid.fill_pits(raster)))
    fdir = grid.flowdir(filled)
    acc = np.asarray(grid.accumulation(fdir), dtype="f8")
    lat_mid = transform[5] + transform[4] * dem.shape[0] / 2
    return Flow(
        np.asarray(filled), np.asarray(fdir), acc * cell_area_km2(transform, lat_mid), transform
    )


def snap(flow: Flow, lon: float, lat: float, radius: int = 3) -> tuple[int, int]:
    """The highest-accumulation cell within `radius` cells of (lon, lat)."""
    r, c = flow.rc(lon, lat)
    r0, c0 = max(r - radius, 0), max(c - radius, 0)
    window = flow.acc_km2[r0 : r + radius + 1, c0 : c + radius + 1]
    i, j = np.unravel_index(int(window.argmax()), window.shape)
    return r0 + int(i), c0 + int(j)


def upstream(flow: Flow, row: int, col: int) -> Mask:
    """Every cell draining through (row, col). Walks the D8 tree upstream (no recursion)."""
    h, w = flow.fdir.shape
    mask = np.zeros((h, w), bool)
    mask[row, col] = True
    stack = [(row, col)]
    while stack:
        r, c = stack.pop()
        for code, (dr, dc) in STEP.items():
            rr, cc = r - dr, c - dc  # neighbour that would flow into (r, c) with this code
            if 0 <= rr < h and 0 <= cc < w and not mask[rr, cc] and flow.fdir[rr, cc] == code:
                mask[rr, cc] = True
                stack.append((rr, cc))
    return mask


def downstream_path(
    flow: Flow, row: int, col: int, max_steps: int = 100_000
) -> list[tuple[int, int]]:
    path = [(row, col)]
    h, w = flow.fdir.shape
    for _ in range(max_steps):
        step = STEP.get(int(flow.fdir[row, col]))
        if step is None:
            break
        row, col = row + step[0], col + step[1]
        if not (0 <= row < h and 0 <= col < w):
            break
        path.append((row, col))
    return path


def main_channel(flow: Flow, basin: Mask, min_area_km2: float) -> Mask:
    return basin & (flow.acc_km2 >= min_area_km2)


def distance_m(flow: Flow, channel: Mask, lat: float) -> Grid2D:
    """Ground distance (m) from every cell to the nearest channel cell."""
    from scipy.ndimage import distance_transform_edt

    dx = abs(flow.transform[0]) * 111_320 * np.cos(np.radians(lat))
    dy = abs(flow.transform[4]) * 111_320
    return np.asarray(distance_transform_edt(~channel, sampling=(dy, dx)), dtype="f8")


def slope_deg(dem: Grid2D, transform: tuple[float, ...], lat: float) -> Grid2D:
    dx = abs(transform[0]) * 111_320 * np.cos(np.radians(lat))
    dy = abs(transform[4]) * 111_320
    gy, gx = np.gradient(dem, dy, dx)
    return np.degrees(np.arctan(np.hypot(gx, gy)))


def hillshade(dem: Grid2D, transform: tuple[float, ...], lat: float) -> NDArray[np.uint8]:
    """Grey relief shading, light from the north-west (azimuth 315°, altitude 45°)."""
    dx = abs(transform[0]) * 111_320 * np.cos(np.radians(lat))
    dy = abs(transform[4]) * 111_320
    gy, gx = np.gradient(dem, dy, dx)
    slope = np.pi / 2 - np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    az, alt = np.radians(315.0), np.radians(45.0)
    shade = np.sin(alt) * np.sin(slope) + np.cos(alt) * np.cos(slope) * np.cos(az - aspect)
    return (np.clip(shade, 0, 1) * 185 + 60).astype(np.uint8)


def read_dem(bbox: tuple[float, float, float, float], cache: Path) -> tuple[Grid2D, Any]:
    """Copernicus GLO-30 heights over bbox (west, south, east, north); cached GeoTIFF."""
    import rasterio
    from rasterio.merge import merge

    if cache.is_file():
        with rasterio.open(cache) as src:
            return src.read(1).astype("f8"), src.transform
    west, south, east, north = bbox
    tiles = [
        "/vsicurl/" + DEM_TILE.format(lat=lat, lon=lon)
        for lat in range(int(np.floor(south)), int(np.floor(north)) + 1)
        for lon in range(int(np.floor(west)), int(np.floor(east)) + 1)
    ]
    sources = [rasterio.open(t) for t in tiles]
    data, transform = merge(sources, bounds=bbox)
    profile = sources[0].profile | {
        "height": data.shape[1],
        "width": data.shape[2],
        "transform": transform,
        "driver": "GTiff",
        "compress": "deflate",
        "tiled": False,
    }
    for key in ("blockxsize", "blockysize"):
        profile.pop(key, None)
    cache.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(cache, "w", **profile) as dst:
        dst.write(data)
    return data[0].astype("f8"), transform


def build(
    config: dict[str, Any], event: dict[str, Any], raw_dir: Path, out_dir: Path
) -> dict[str, Any]:
    import rasterio

    cfg = config["terrain"]
    dem, transform = read_dem(tuple(event["bbox_relief"]), raw_dir / "dem_relief.tif")
    t6 = (transform.a, transform.b, transform.c, transform.d, transform.e, transform.f)
    flow = route(dem, t6)
    lat_mid = (event["bbox_relief"][1] + event["bbox_relief"][3]) / 2
    west, south, east, north = event["bbox_change"]
    r_top, c_left = flow.rc(west, north)
    r_bot, c_right = flow.rc(east, south)
    in_change = np.zeros(dem.shape, bool)
    in_change[max(r_top, 0) : r_bot + 1, max(c_left, 0) : c_right + 1] = True

    labels = np.zeros(dem.shape, np.uint8)
    names = sorted(cfg["outlets"])
    distances = []
    sais: dict[str, Any] = {}
    for k, name in enumerate(names, start=1):
        outlet = cfg["outlets"][name]
        r, c = snap(flow, outlet["lon"], outlet["lat"])
        basin = upstream(flow, r, c)
        labels[basin & (labels == 0)] = k
        lane = main_channel(
            flow, basin | _downstream_mask(flow, r, c), cfg["corridor_min_area_km2"]
        )
        distances.append(distance_m(flow, lane, lat_mid))
        lon, lat = flow.lonlat(r, c)
        sais[name] = {
            "label": k,
            "outlet": [round(lon, 5), round(lat, 5)],
            "area_km2": round(float(flow.acc_km2[r, c]), 1),
            "relief_m": round(float(np.nanmax(dem[basin]) - dem[r, c]), 0),
            "mean_slope_deg": round(float(np.nanmean(slope_deg(dem, t6, lat_mid)[basin])), 1),
            "note": outlet["note"],
        }
    # Each cell belongs to its nearest sai. Corridor: within the buffer of the channel.
    # Bands: a ring further out (same ground on both sides, no corridor of any sai inside),
    # the reference that has the same fields and streets but no channel.
    dist = np.stack(distances)
    nearest = (dist.argmin(axis=0) + 1).astype(np.uint8)
    closest = dist.min(axis=0)
    corridors = np.where(in_change & (closest <= cfg["corridor_buffer_m"]), nearest, 0).astype(
        np.uint8
    )
    ring = (closest > cfg["band_near_m"]) & (closest <= cfg["band_far_m"])
    bands = np.where(in_change & ring, nearest, 0).astype(np.uint8)
    area = cell_area_km2(t6, lat_mid)
    for k, name in enumerate(names, start=1):
        sais[name]["corridor_km2"] = round(float((corridors == k).sum() * area), 2)
        sais[name]["bands_km2"] = round(float((bands == k).sum() * area), 2)
    out_dir.mkdir(parents=True, exist_ok=True)
    profile = {
        "driver": "GTiff",
        "height": dem.shape[0],
        "width": dem.shape[1],
        "count": 1,
        "crs": "EPSG:4326",
        "transform": transform,
        "compress": "deflate",
    }
    for name, array, dtype in (
        ("acc_km2", flow.acc_km2, "float32"),
        ("basins", labels, "uint8"),
        ("corridors", corridors, "uint8"),
        ("bands", bands, "uint8"),
        ("slope_deg", slope_deg(dem, t6, lat_mid), "float32"),
    ):
        with rasterio.open(out_dir / f"{name}.tif", "w", dtype=dtype, **profile) as dst:
            dst.write(array.astype(dtype), 1)
    from PIL import Image

    Image.fromarray(hillshade(dem, t6, lat_mid)).save(out_dir / "hillshade.png", optimize=True)
    west_r, north_r = transform.c, transform.f
    east_r = west_r + transform.a * dem.shape[1]
    south_r = north_r + transform.e * dem.shape[0]
    corners = [[west_r, north_r], [east_r, north_r], [east_r, south_r], [west_r, south_r]]
    summary = {
        "config": cfg,
        "bbox_relief": event["bbox_relief"],
        "hillshade": {
            "file": "layers/terrain/hillshade.png",
            "corners": [[round(x, 6), round(y, 6)] for x, y in corners],
        },
        "sais": sais,
    }
    (out_dir / "terrain.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n")
    return summary


def _downstream_mask(flow: Flow, row: int, col: int) -> Mask:
    """The channel below the outlet: the outlet sits at the top of the fan, the villages below."""
    mask = np.zeros(flow.fdir.shape, bool)
    for r, c in downstream_path(flow, row, col):
        mask[r, c] = True
    return mask


def main() -> None:
    configure_logging()
    summary = build(
        json.loads(CONFIG_FILE.read_text()), json.loads(EVENT_FILE.read_text()), RAW_DIR, OUT_DIR
    )
    for name, sai in summary["sais"].items():
        log.info("sai %s: %s", name, sai)


if __name__ == "__main__":
    main()
