"""Data for the 3D hero view (MapLibre terrain), written to data/web/layers/terrain3d/:

- {z}/{x}/{y}.png: Copernicus DEM GLO-30 as terrain-RGB tiles (Mapbox encoding:
  height = -10000 + (R*65536 + G*256 + B) * 0.1 m), zoom ZMIN..ZMAX over the relief bbox;
- the Sentinel-2 "after" image of the change area (from pipeline.s2_layers) to drape over the
  town, with its corners;
- index.json: tile template and zooms, the image, and the camera path: the D8 main channel of
  sai A from its upper end down to the town (where the terrain sends water — not the flow).

    uv run --group pipeline python -m pipeline.terrain3d

Uses the DEM and the routing of pipeline.terrain and the S2 reader of pipeline.sentinel2; the
analysis outputs are not touched.
"""

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray
from PIL import Image

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.terrain import STEP, read_dem, route, snap

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
RAW = REPO_ROOT / "data" / "raw" / "terrain3d"
# the wider DEM window fetched in stage 1 (72.25-72.75 E, 40.95-41.45 N), reused when it covers
LOCAL_DEM = REPO_ROOT / "data" / "raw" / "dem" / "dem.tif"
WEB = REPO_ROOT / "data" / "web"
OUT = WEB / "layers" / "terrain3d"
ZMIN, ZMAX = 10, 11  # 11 ≈ 60 m: smooth on integrated graphics (measured, CPU x4)
TILE = 256
# the DEM window spans the zoom-12 tiles over the bbox (inside the local stage-1 DEM); coarser
# tiles reach further out and take the nearest height there
DEM_EXTENT_ZOOM = 12
PATH_STOP_LAT = 41.03  # the camera path ends over the town
PATH_POINTS = 48
log = get_logger("terrain3d")

R = 6378137.0


def tile_bounds(z: int, x: int, y: int) -> tuple[float, float, float, float]:
    """lon/lat bounds (west, south, east, north) of an XYZ tile."""
    n = 2**z

    def lat(yy: int) -> float:
        return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * yy / n))))

    return x / n * 360 - 180, lat(y + 1), (x + 1) / n * 360 - 180, lat(y)


def tiles_for(bbox: tuple[float, float, float, float], z: int) -> list[tuple[int, int]]:
    w, s, e, n = bbox
    count = 2**z

    def tx(lon: float) -> int:
        return int((lon + 180) / 360 * count)

    def ty(lat: float) -> int:
        r = math.radians(lat)
        return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * count)

    return [(x, y) for x in range(tx(w), tx(e) + 1) for y in range(ty(n), ty(s) + 1)]


def encode_rgb(height: NDArray[np.floating]) -> NDArray[np.uint8]:
    v = np.clip(np.round((np.nan_to_num(height) + 10000) * 10), 0, 2**24 - 1).astype(np.uint32)
    return np.dstack([(v >> 16) & 255, (v >> 8) & 255, v & 255]).astype(np.uint8)


def decode_rgb(rgb: NDArray[np.uint8]) -> NDArray[np.floating]:
    r, g, b = (rgb[..., i].astype(np.float64) for i in range(3))
    return -10000 + (r * 65536 + g * 256 + b) * 0.1


def load_dem(ext: tuple[float, float, float, float]) -> tuple[NDArray[np.floating], Any]:
    import rasterio

    if LOCAL_DEM.is_file():
        with rasterio.open(LOCAL_DEM) as src:
            b = src.bounds
            if b.left <= ext[0] and b.bottom <= ext[1] and b.right >= ext[2] and b.top >= ext[3]:
                return src.read(1).astype("f8"), src.transform
    return read_dem(ext, RAW / "dem_tiles.tif")


def fill_nearest(tile: NDArray[np.floating]) -> NDArray[np.floating]:
    """Cells without a height (outside the DEM window, or its 0-valued merge edge) take the
    nearest valid height."""
    from scipy.ndimage import distance_transform_edt

    bad = ~np.isfinite(tile) | (tile == 0)
    if not bad.any() or bad.all():
        return tile
    idx = np.asarray(distance_transform_edt(bad, return_distances=False, return_indices=True))
    return tile[tuple(idx)]


def write_tiles(
    dem: NDArray[np.floating], transform: Any, bbox: tuple[float, float, float, float], out: Path
) -> int:
    import rasterio
    from rasterio.warp import Resampling, reproject

    written = 0
    for z in range(ZMIN, ZMAX + 1):
        for x, y in tiles_for(bbox, z):
            w, s, e, n = tile_bounds(z, x, y)
            x0, y1 = math.radians(w) * R, R * math.log(math.tan(math.pi / 4 + math.radians(n) / 2))
            x1, y0 = math.radians(e) * R, R * math.log(math.tan(math.pi / 4 + math.radians(s) / 2))
            dst_t = rasterio.Affine((x1 - x0) / TILE, 0, x0, 0, -(y1 - y0) / TILE, y1)
            tile = np.full((TILE, TILE), np.nan)
            reproject(
                dem,
                tile,
                src_transform=transform,
                src_crs="EPSG:4326",
                dst_transform=dst_t,
                dst_crs="EPSG:3857",
                resampling=Resampling.bilinear,
                dst_nodata=np.nan,
            )
            path = out / str(z) / str(x) / f"{y}.png"
            path.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(encode_rgb(fill_nearest(tile))).save(path, optimize=True)
            written += 1
    return written


def channel_path(config: dict[str, Any], event: dict[str, Any]) -> list[list[float]]:
    """Sai A's main channel from where it starts (upstream area ≥ corridor threshold) down to the
    town, thinned to PATH_POINTS lon/lat points."""
    dem, transform = read_dem(
        tuple(event["bbox_relief"]), REPO_ROOT / "data/raw/terrain/dem_relief.tif"
    )
    t6 = (transform.a, transform.b, transform.c, transform.d, transform.e, transform.f)
    flow = route(dem, t6)
    outlet = config["terrain"]["outlets"]["A"]
    r, c = snap(flow, outlet["lon"], outlet["lat"])
    min_km2 = config["terrain"]["corridor_min_area_km2"]
    up = [(r, c)]
    h, w = flow.fdir.shape
    while True:  # climb along the biggest tributary
        best = None
        for code, (dr, dc) in STEP.items():
            rr, cc = up[-1][0] - dr, up[-1][1] - dc
            flows_in = 0 <= rr < h and 0 <= cc < w and flow.fdir[rr, cc] == code
            if flows_in and (best is None or flow.acc_km2[rr, cc] > flow.acc_km2[best]):
                best = (rr, cc)
        if best is None or flow.acc_km2[best] < min_km2:
            break
        up.append(best)
    cells = up[::-1]
    rr, cc = r, c  # then down the channel to the town
    while True:
        step = STEP.get(int(flow.fdir[rr, cc]))
        if step is None:
            break
        rr, cc = rr + step[0], cc + step[1]
        if not (0 <= rr < h and 0 <= cc < w) or flow.lonlat(rr, cc)[1] < PATH_STOP_LAT:
            break
        cells.append((rr, cc))
    idx = np.linspace(0, len(cells) - 1, PATH_POINTS).round().astype(int)
    return [[round(v, 5) for v in flow.lonlat(*cells[i])] for i in idx]


def run(config: dict[str, Any], event: dict[str, Any], out: Path) -> dict[str, Any]:
    bbox = tuple(event["bbox_relief"])
    # DEM over the highest-zoom tiles that touch the bbox; lower zooms reuse it, and cells
    # outside it take the nearest height (no cliffs at the horizon)
    tb = [tile_bounds(DEM_EXTENT_ZOOM, x, y) for x, y in tiles_for(bbox, DEM_EXTENT_ZOOM)]
    ext = (
        min(t[0] for t in tb),
        min(t[1] for t in tb),
        max(t[2] for t in tb),
        max(t[3] for t in tb),
    )
    dem, transform = load_dem(ext)
    out.mkdir(parents=True, exist_ok=True)
    n = write_tiles(dem, transform, bbox, out)

    # The S2 "after" image already exported for the change area (pipeline.s2_layers) is draped
    # over the town; the upper catchments show the DEM's own shading. (Reading S2 over the whole
    # relief bbox stalled on the network, and the story needs the image over the town only.)
    s2 = json.loads((WEB / "layers" / "s2" / "index.json").read_text())
    after_day = s2["layers"]["brightened_built_up"]["to"]
    after = s2["layers"][after_day]
    # 3D drape: half resolution, and the warped scene's black nodata edge made transparent so
    # it does not stand up as a dark wall on the terrain
    rgb = np.asarray(Image.open(WEB / after["file"]).convert("RGB"))
    alpha = np.where(rgb.max(axis=2) < 10, 0, 255).astype(np.uint8)
    drape = Image.fromarray(np.dstack([rgb, alpha]))
    drape = drape.resize((drape.width // 2, drape.height // 2), Image.Resampling.BILINEAR)
    drape.save(out / "s2-drape.png", optimize=True)

    index = {
        "tiles": "layers/terrain3d/{z}/{x}/{y}.png",
        "encoding": "mapbox",
        "minzoom": ZMIN,
        "maxzoom": ZMAX,
        "bounds": list(ext),
        "tile_count": n,
        "dem": "Copernicus DEM GLO-30 (© DLR/Airbus)",
        "image": {
            "file": "layers/terrain3d/s2-drape.png",
            "corners": s2["corners"],
            "date": after_day,
            "source": f"Sentinel-2 L2A {after['scene']} (ESA Copernicus)",
        },
        "path": {
            "lonlat": channel_path(config, event),
            "what": "D8 main channel of sai A from the Copernicus DEM: where the terrain sends "
            "water, not where the mudflow went",
        },
    }
    (out / "index.json").write_text(json.dumps(index, indent=2) + "\n")
    return index


LANDING_OUT = WEB / "layers" / "landing"
LANDING_CELL = 3  # DEM cells (≈ 30 m) per landing grid cell: ≈ 90 m, light enough for a toy scene
LANDING_LIGHTS = 900  # building centroids drawn as village lights


def landing(event: dict[str, Any], out: Path, osm_file: Path) -> dict[str, Any]:
    """Data for the landing illustration (three.js): a coarse height grid of the three
    catchments (uint16 metres, row 0 = north) and village lights at OSM building centroids."""
    import rasterio
    from rasterio.windows import from_bounds

    bbox = tuple(event["bbox_relief"])
    with rasterio.open(LOCAL_DEM) as src:
        win = from_bounds(*bbox, transform=src.transform).round_offsets().round_lengths()
        dem = src.read(1, window=win).astype("f8")
        t = src.window_transform(win)
    dem = fill_nearest(np.where(dem <= 0, np.nan, dem))
    k = LANDING_CELL
    h, w = (dem.shape[0] // k) * k, (dem.shape[1] // k) * k
    grid = dem[:h, :w].reshape(h // k, k, w // k, k).mean(axis=(1, 3))
    out.mkdir(parents=True, exist_ok=True)
    np.round(grid).astype("<u2").tofile(out / "relief.bin")
    west, north = t.c, t.f
    east, south = west + t.a * w, north + t.e * h
    ways = json.loads(osm_file.read_text())["elements"]
    centres = [
        [
            round(sum(p["lon"] for p in e["geometry"]) / len(e["geometry"]), 5),
            round(sum(p["lat"] for p in e["geometry"]) / len(e["geometry"]), 5),
        ]
        for e in ways
        if "building" in e.get("tags", {}) and e.get("geometry")
    ]
    step = max(1, len(centres) // LANDING_LIGHTS)
    index = {
        "relief": {
            "file": "layers/landing/relief.bin",
            "dtype": "uint16 little-endian, metres, row 0 = north",
            "width": int(grid.shape[1]),
            "height": int(grid.shape[0]),
            "bounds": [round(west, 6), round(south, 6), round(east, 6), round(north, 6)],
            "elev_min_m": int(np.floor(grid.min())),
            "elev_max_m": int(np.ceil(grid.max())),
            "source": "Copernicus DEM GLO-30 (© DLR/Airbus), averaged",
        },
        "lights": "layers/landing/lights.geojson",
        "channels": "analysis/channels.geojson",
        "what": "illustration only: terrain and channels from the DEM; the flow drawn along sai "
        "A is where the terrain sends water, not an observation",
    }
    lights = {
        "type": "FeatureCollection",
        "source": "OpenStreetMap building centroids (ODbL), every few buildings",
        "features": [
            {
                "type": "Feature",
                "properties": {},
                "geometry": {"type": "MultiPoint", "coordinates": centres[::step]},
            }
        ],
    }
    (out / "lights.geojson").write_text(json.dumps(lights, separators=(",", ":")) + "\n")
    (out / "index.json").write_text(json.dumps(index) + "\n")
    return index | {"n_lights": len(centres[::step])}


def main() -> None:
    configure_logging()
    event = json.loads(EVENT_FILE.read_text())
    index = run(json.loads(CONFIG_FILE.read_text()), event, OUT)
    lan = landing(
        event,
        LANDING_OUT,
        REPO_ROOT / "data" / "cache" / "osm" / "buildings-roads-change-bbox.json",
    )
    log.info(
        "landing: %dx%d grid, %d lights",
        lan["relief"]["width"],
        lan["relief"]["height"],
        lan["n_lights"],
    )
    log.info(
        "terrain3d: %d tiles, path of %d points", index["tile_count"], len(index["path"]["lonlat"])
    )


if __name__ == "__main__":
    main()
