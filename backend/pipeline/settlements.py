"""Results split by settlement: Sentinel-2 brightening and NISAR coherence on built-up land
(ESA WorldCover) inside each sai corridor, its reference bands and elsewhere, separately for
Kochkor-Ata, Kurulush, Boston and Mombekov (OSM boundaries, one cached Overpass answer).

    uv run --group pipeline python -m pipeline.settlements
"""

import json
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.nisar_zones import RAW_DIR as NISAR_RAW
from pipeline.sentinel2 import RAW_DIR as S2_RAW
from pipeline.sentinel2 import indices, read_scene
from pipeline.zones import WORLDCOVER, on_grid

OSM_FILE = REPO_ROOT / "data" / "cache" / "osm" / "settlements-geom.json"
CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
OUT_DIR = REPO_ROOT / "data" / "derived" / "settlements"
BUILT_UP = 50
log = get_logger("settlements")

Ring = list[tuple[float, float]]


def rings(ways: list[Ring]) -> list[Ring]:
    """Join open ways end to end into closed rings (OSM multipolygon outers)."""
    pending = [list(w) for w in ways if len(w) > 1]
    closed: list[Ring] = []
    while pending:
        ring = pending.pop(0)
        while ring[0] != ring[-1]:
            for i, w in enumerate(pending):
                if w[0] == ring[-1]:
                    ring += w[1:]
                elif w[-1] == ring[-1]:
                    ring += w[::-1][1:]
                else:
                    continue
                pending.pop(i)
                break
            else:
                ring.append(ring[0])  # unmatched gap: close it straight
        closed.append(ring)
    return closed


def settlement_polygons(osm: dict[str, Any]) -> dict[str, list[Ring]]:
    out = {}
    for el in osm["elements"]:
        ways = [
            [(p["lon"], p["lat"]) for p in m["geometry"]]
            for m in el.get("members", [])
            if m["type"] == "way" and m.get("role", "outer") in ("outer", "") and m.get("geometry")
        ]
        out[el["tags"]["name"]] = rings(ways)
    return out


def write_settlement_raster(
    polygons: dict[str, list[Ring]], terrain_dir: Path, path: Path
) -> dict[int, str]:
    """Settlement labels on the terrain grid (EPSG:4326), for on_grid onto any sensor."""
    import rasterio
    from rasterio.features import rasterize

    with rasterio.open(terrain_dir / "corridors.tif") as src:
        profile, shape, transform = src.profile, src.shape, src.transform
    names = {}
    shapes = []
    for k, (name, rs) in enumerate(sorted(polygons.items()), start=1):
        names[k] = name
        shapes += [({"type": "Polygon", "coordinates": [r]}, k) for r in rs]
    labels = rasterize(shapes, out_shape=shape, transform=transform, fill=0, dtype="uint8")
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(labels, 1)
    return names


def zone_masks(
    corridors: NDArray[np.uint8],
    bands: NDArray[np.uint8],
    places: NDArray[np.uint8],
    cover: NDArray[np.uint8],
    sais: dict[int, str],
    towns: dict[int, str],
) -> dict[str, NDArray[np.bool_]]:
    built = cover == BUILT_UP
    masks: dict[str, NDArray[np.bool_]] = {}
    for t, town in towns.items():
        inside = built & (places == t)
        masks[f"{town}|elsewhere"] = inside & (corridors == 0) & (bands == 0)
        for s, sai in sais.items():
            masks[f"{town}|corridor_{sai}"] = inside & (corridors == s)
            masks[f"{town}|band_{sai}"] = inside & (bands == s)
    return masks


def _labels(path: Path, meta: dict[str, Any], shape: tuple[int, int]) -> NDArray[np.uint8]:
    return on_grid(path, meta, shape)


def run(
    config: dict[str, Any], event: dict[str, Any], terrain_dir: Path, out_dir: Path
) -> dict[str, Any]:
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    sais = {sai["label"]: name for name, sai in terrain["sais"].items()}
    polygons = settlement_polygons(json.loads(OSM_FILE.read_text()))
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "settlements.geojson").write_text(
        json.dumps(
            {
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "properties": {"name": name, "source": "OpenStreetMap (ODbL)"},
                        "geometry": {
                            "type": "MultiPolygon",
                            "coordinates": [
                                [[[round(x, 5), round(y, 5)] for x, y in r]] for r in rs
                            ],
                        },
                    }
                    for name, rs in sorted(polygons.items())
                ],
            },
            ensure_ascii=False,
        )
    )
    towns = write_settlement_raster(
        polygons,
        terrain_dir,
        out_dir / "settlements.tif",
    )
    result: dict[str, Any] = {
        "cover": "built-up only (ESA WorldCover 2021 class 50)",
        "s2": {},
        "coherence": {},
    }

    # Sentinel-2: share of pixels brightened above the threshold
    bbox = tuple(event["bbox_change"])
    scenes = {d: read_scene(d, bbox, S2_RAW) for d in ("2026-07-06", "2026-07-11", "2026-07-16")}
    meta, shape = scenes["2026-07-11"]["meta"], scenes["2026-07-11"]["blue"].shape
    masks = zone_masks(
        _labels(terrain_dir / "corridors.tif", meta, shape),
        _labels(terrain_dir / "bands.tif", meta, shape),
        _labels(out_dir / "settlements.tif", meta, shape),
        on_grid("/vsicurl/" + WORLDCOVER, meta, shape),
        sais,
        towns,
    )
    thr = config["optical"]["brightening_threshold"]
    for role, (a, b) in {
        "event": ("2026-07-11", "2026-07-16"),
        "control": ("2026-07-06", "2026-07-11"),
    }.items():
        va, _, ca = indices(scenes[a])
        vb, _, cb = indices(scenes[b])
        ok, bright = ca & cb, (vb - va) > thr
        result["s2"][role] = {
            name: {
                "pixels": int((ok & m).sum()),
                "brightened_pct": round(float(100 * bright[ok & m].mean()), 2)
                if (ok & m).any()
                else None,
            }
            for name, m in masks.items()
        }

    # NISAR coherence (mean) for every cached GUNW pair of both tracks
    for stack in ("kochkor-ata-nisar-092d", "kochkor-ata-nisar-156a"):
        result["coherence"][stack] = {}
        for path in sorted((NISAR_RAW / stack).glob("*GUNW*.npz")):
            with np.load(path) as z:
                coh, x, y = z["coherence_values"].astype("f8"), z["coherence_x"], z["coherence_y"]
                epsg, ref, sec = int(z["epsg"]), str(z["reference"])[:10], str(z["secondary"])[:10]
            dx, dy = float(x[1] - x[0]), float(y[1] - y[0])
            gmeta = {
                "crs": f"EPSG:{epsg}",
                "transform": [dx, 0.0, float(x[0]) - dx / 2, 0.0, dy, float(y[0]) - dy / 2],
            }
            gm = zone_masks(
                _labels(terrain_dir / "corridors.tif", gmeta, coh.shape),
                _labels(terrain_dir / "bands.tif", gmeta, coh.shape),
                _labels(out_dir / "settlements.tif", gmeta, coh.shape),
                on_grid("/vsicurl/" + WORLDCOVER, gmeta, coh.shape),
                sais,
                towns,
            )
            ok = np.isfinite(coh)
            result["coherence"][stack][f"{ref}_{sec}"] = {
                name: {
                    "pixels": int((ok & m).sum()),
                    "mean": round(float(coh[ok & m].mean()), 3) if (ok & m).any() else None,
                }
                for name, m in gm.items()
            }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "settlement-zones.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    )
    return result


def main() -> None:
    configure_logging()
    run(
        json.loads(CONFIG_FILE.read_text()),
        json.loads(EVENT_FILE.read_text()),
        TERRAIN_DIR,
        OUT_DIR,
    )
    log.info("Wrote %s", OUT_DIR / "settlement-zones.json")


if __name__ == "__main__":
    main()
