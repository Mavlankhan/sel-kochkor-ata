"""GPM IMERG Late (V07) rain over the catchments of the three sais: daily totals for the 30 days
before the event and half-hourly rain from the event day to
DAYS_AFTER days after it.

    uv run --group pipeline python -m pipeline.rain_event

Subsets come from NASA's cloud OPeNDAP (needs the Earthdata token and the GES DISC app
approved). IMERG cells are 0.1° (size in km written to rain.json): a catchment value is
the area-weighted mean of the cells it overlaps (weights from pipeline.terrain's basins
raster). This is rain over a cell of several kilometres, not rain over a street; convective
storms can be missed entirely.

Accumulations are counted back from the event time (13.07 13:30 UTC = 19:30 local):
"before 7 days" = the 7 daily totals ending the day before the event plus the half-hours of the
event day up to the event time.
"""

import datetime as dt
import json
import os
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import ENV_FILE, REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.remote_crop import load_earthdata_env

EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
RAW_DIR = REPO_ROOT / "data" / "raw" / "imerg"
OUT_DIR = REPO_ROOT / "data" / "derived" / "rain"
CMR = "https://cmr.earthdata.nasa.gov/search/granules.json"
DAILY = "GPM_3IMERGDL"  # daily, mm (accumulated over the UTC day)
HALF_HOURLY = "GPM_3IMERGHHL"  # half-hourly, mm/hr
GRID_STEP = 0.1
# daily and half-hourly rain are kept through the end of this many days after the event day:
# the timeline shows the week up to the last image pass (19.07); accumulations still count
# back from the event time only
DAYS_AFTER = 6
log = get_logger("rain")


def cell_index(lon: float, lat: float) -> tuple[int, int]:
    """IMERG global grid: lon -180..180 (3600), lat -90..90 (1800), cell centres at .05."""
    return int((lon + 180) / GRID_STEP), int((lat + 90) / GRID_STEP)


def cell_window(bbox: tuple[float, float, float, float]) -> tuple[slice, slice]:
    west, south, east, north = bbox
    i0, j0 = cell_index(west, south)
    i1, j1 = cell_index(east, north)
    return slice(i0, i1 + 1), slice(j0, j1 + 1)


def basin_weights(terrain_dir: Path, lon_slice: slice, lat_slice: slice) -> dict[str, np.ndarray]:
    """sai → weights[lon, lat] over the IMERG window = share of the basin in each cell."""
    import rasterio

    with rasterio.open(terrain_dir / "basins.tif") as src:
        labels, transform = src.read(1), src.transform
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    rows, cols = np.indices(labels.shape)
    lons = transform.c + (cols + 0.5) * transform.a
    lats = transform.f + (rows + 0.5) * transform.e
    li = ((lons + 180) / GRID_STEP).astype(int) - lon_slice.start
    lj = ((lats + 90) / GRID_STEP).astype(int) - lat_slice.start
    n_lon, n_lat = lon_slice.stop - lon_slice.start, lat_slice.stop - lat_slice.start
    weights: dict[str, np.ndarray] = {}
    for name, sai in terrain["sais"].items():
        m = labels == sai["label"]
        w = np.zeros((n_lon, n_lat))
        np.add.at(w, (li[m], lj[m]), 1.0)
        weights[name] = w / w.sum()
    return weights


def granules(short_name: str, start: dt.datetime, end: dt.datetime) -> list[tuple[str, str]]:
    """(granule title, cloud OPeNDAP URL) in time order."""
    params = {
        "short_name": short_name,
        "version": "07",
        "page_size": "2000",
        "temporal": f"{start:%Y-%m-%dT%H:%M:%SZ},{end:%Y-%m-%dT%H:%M:%SZ}",
        "sort_key": "start_date",
    }
    with urllib.request.urlopen(f"{CMR}?{urllib.parse.urlencode(params)}", timeout=120) as r:
        entries = json.load(r)["feed"]["entry"]
    out = []
    for e in entries:
        url = next(
            (link["href"] for link in e["links"] if "opendap.earthdata" in link["href"]), None
        )
        if url:
            out.append((e["title"], url))
    return out


def fetch_subset(
    url: str, variable: str, lon_slice: slice, lat_slice: slice, cache: Path
) -> np.ndarray:
    """precipitation[time=0][lon][lat] over the window, via DAP4 CSV (tiny; cached as .npy)."""
    if cache.is_file():
        return np.load(cache)
    lons = f"{lon_slice.start}:{lon_slice.stop - 1}"
    lats = f"{lat_slice.start}:{lat_slice.stop - 1}"
    ce = f"{variable}[0][{lons}][{lats}]"
    req = urllib.request.Request(
        f"{url}.dap.csv?" + urllib.parse.urlencode({"dap4.ce": ce}),
        headers={"Authorization": f"Bearer {os.environ['EARTHDATA_TOKEN']}"},
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        text = r.read().decode()
    if "Error {" in text:
        raise RuntimeError(f"OPeNDAP error for {url.rsplit('/', 1)[-1]}: {text[:200]}")
    rows = [line.split(",")[1:] for line in text.splitlines() if line.startswith(variable)]
    values = np.array([[float(v) for v in row] for row in rows])
    values[values < 0] = np.nan  # fill values
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.save(cache, values)
    return values


def run(event: dict[str, Any], terrain_dir: Path, raw_dir: Path, out_dir: Path) -> dict[str, Any]:
    t_event = dt.datetime.fromisoformat(event["time_utc"].replace("Z", "+00:00"))
    lon_s, lat_s = cell_window(tuple(event["bbox_relief"]))
    lat_mid = (event["bbox_relief"][1] + event["bbox_relief"][3]) / 2
    weights = basin_weights(terrain_dir, lon_s, lat_s)

    day0 = dt.datetime.combine(t_event.date(), dt.time(), tzinfo=dt.UTC)
    daily = {}
    for title, url in granules(
        DAILY, day0 - dt.timedelta(days=30), day0 + dt.timedelta(days=DAYS_AFTER, hours=23)
    ):
        day = title.split("3IMERG.")[1][:8]
        grid = fetch_subset(url, "/precipitation", lon_s, lat_s, raw_dir / "daily" / f"{day}.npy")
        daily[f"{day[:4]}-{day[4:6]}-{day[6:]}"] = {
            k: float(np.nansum(w * grid)) for k, w in weights.items()
        } | {"max_cell": float(np.nanmax(grid))}
    half = {}
    for title, url in granules(
        HALF_HOURLY, day0, day0 + dt.timedelta(days=DAYS_AFTER, hours=23, minutes=59)
    ):
        stamp = title.split("3IMERG.")[1][:16]  # 20260713-S133000
        grid = fetch_subset(
            url, "/Grid/precipitation", lon_s, lat_s, raw_dir / "half" / f"{stamp}.npy"
        )
        start = dt.datetime.strptime(stamp, "%Y%m%d-S%H%M%S").replace(tzinfo=dt.UTC)
        # mm/hr over 30 min -> mm
        half[start.isoformat().replace("+00:00", "Z")] = {
            k: float(np.nansum(w * grid)) * 0.5 for k, w in weights.items()
        } | {"max_cell": float(np.nanmax(grid)) * 0.5}

    names = list(weights)
    before_event = {
        k: v
        for k, v in half.items()
        if dt.datetime.fromisoformat(k.replace("Z", "+00:00")) < t_event
    }

    def total(days: int, name: str) -> float:
        first = (t_event.date() - dt.timedelta(days=days)).isoformat()
        whole = sum(v[name] for d, v in daily.items() if first <= d < t_event.date().isoformat())
        return round(whole + sum(v[name] for v in before_event.values()), 1)

    result = {
        "product": "GPM IMERG Late Run V07 (GPM_3IMERGDL daily, GPM_3IMERGHHL half-hourly), 0.1°",
        "event_time_utc": event["time_utc"],
        "cell_km": {
            "east_west": round(GRID_STEP * 111.32 * float(np.cos(np.radians(lat_mid))), 1),
            "north_south": round(GRID_STEP * 111.32, 1),
            "latitude": round(lat_mid, 2),
        },
        "accumulation_mm": {
            name: {f"{n}d": total(n, name) for n in (1, 3, 7, 30)} for name in names
        },
        "event_day_utc_mm": {
            name: round(daily.get(t_event.date().isoformat(), {}).get(name, float("nan")), 1)
            for name in names
        },
        "daily_mm": {d: {k: round(v, 2) for k, v in row.items()} for d, row in daily.items()},
        "half_hourly_mm": {t: {k: round(v, 2) for k, v in row.items()} for t, row in half.items()},
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "rain.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    load_earthdata_env(ENV_FILE, os.environ)
    result = run(json.loads(EVENT_FILE.read_text()), TERRAIN_DIR, RAW_DIR, OUT_DIR)
    log.info("accumulations before the event (mm): %s", result["accumulation_mm"])
    log.info("UTC day of the event (mm): %s", result["event_day_utc_mm"])


if __name__ == "__main__":
    main()
