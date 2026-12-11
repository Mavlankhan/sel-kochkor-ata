"""NISAR L-band backscatter change per zone, read from the stacks pipeline.prepare_nisar wrote
(data/derived/<stack>/stack.npz, HH/HV dB on an EPSG:3857 grid), for every consecutive pair:
the pair across the event and the pairs without it.

    uv run --group pipeline python -m pipeline.nisar_zones

Coherence (GUNW, 20 m) per zone comes from the pair crops prepare_nisar cached in
data/raw/<stack>/: mean coherence and the share of pixels below the configured "low" value.
Low coherence means the surface changed between passes (or vegetation, or water); it is
compared across zones and against the pairs without the event, never read on its own."""

import json
from itertools import pairwise
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import REPO_ROOT, Settings
from app.core.logging import configure_logging, get_logger
from pipeline.radar_zones import zone_change
from pipeline.zones import WORLDCOVER, on_grid, strata

CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
OUT_DIR = REPO_ROOT / "data" / "derived" / "nisar-zones"
RAW_DIR = REPO_ROOT / "data" / "raw"
log = get_logger("nisar-zones")


def stack_grid(stack_file: Path) -> tuple[dict[str, Any], dict[str, np.ndarray], list[str]]:
    with np.load(stack_file) as npz:
        xmin, ymin, xmax, ymax = (float(v) for v in npz["bounds_merc"])
        hh, hv = npz["hh"], npz["hv"]
        dates = [str(d) for d in npz["dates"]]
    rows, cols = hh.shape[1:]
    transform = [(xmax - xmin) / cols, 0.0, xmin, 0.0, -(ymax - ymin) / rows, ymax]
    return {"crs": "EPSG:3857", "transform": transform}, {"HH": hh, "HV": hv}, dates


def coherence_by_zone(
    raw_dir: Path, stack_id: str, terrain_dir: Path, names: dict[int, str], low: float
) -> dict[str, Any]:
    """Pair (from_to) → zone → mean coherence and % below `low`, from cached GUNW crops."""
    out: dict[str, Any] = {}
    for path in sorted((raw_dir / stack_id).glob("*GUNW*.npz")):
        with np.load(path) as z:
            coh = z["coherence_values"].astype("f8")
            x, y = z["coherence_x"], z["coherence_y"]
            epsg = int(z["epsg"])
            ref, sec = str(z["reference"])[:10], str(z["secondary"])[:10]
        dx, dy = float(x[1] - x[0]), float(y[1] - y[0])
        meta = {
            "crs": f"EPSG:{epsg}",
            "transform": [dx, 0.0, float(x[0]) - dx / 2, 0.0, dy, float(y[0]) - dy / 2],
        }
        masks = strata(
            on_grid(terrain_dir / "corridors.tif", meta, coh.shape),
            on_grid(terrain_dir / "bands.tif", meta, coh.shape),
            on_grid("/vsicurl/" + WORLDCOVER, meta, coh.shape),
            names,
        )
        valid = np.isfinite(coh)
        cells = {}
        for name, mask in masks.items():
            m = valid & mask
            n = int(m.sum())
            cells[name] = {
                "pixels": n,
                "mean": round(float(coh[m].mean()), 3) if n else None,
                "low_pct": round(float(100 * (coh[m] < low).mean()), 2) if n else None,
            }
        out[f"{ref}_{sec}"] = cells
    return out


def run(
    config: dict[str, Any], event: dict[str, Any], data_dir: Path, terrain_dir: Path, out_dir: Path
) -> dict[str, Any]:
    terrain = json.loads((terrain_dir / "terrain.json").read_text())
    names = {sai["label"]: name for name, sai in terrain["sais"].items()}
    threshold = config["radar"]["change_threshold_db"]
    result: dict[str, Any] = {
        "threshold_db": threshold,
        "coherence_low": config["radar"]["coherence_low"],
        "stacks": {},
    }
    for stack in event["stacks"]:
        if stack["sensor"] != "NISAR" or not (data_dir / stack["id"] / "stack.npz").is_file():
            continue
        meta, pols, dates = stack_grid(data_dir / stack["id"] / "stack.npz")
        shape = pols["HH"].shape[1:]
        masks = strata(
            on_grid(terrain_dir / "corridors.tif", meta, shape),
            on_grid(terrain_dir / "bands.tif", meta, shape),
            on_grid("/vsicurl/" + WORLDCOVER, meta, shape),
            names,
        )
        event_pair = tuple(stack["event_pair"])
        pairs: dict[str, Any] = {}
        for i, (a, b) in enumerate(pairwise(dates)):
            role = "event" if (a, b) == event_pair else "control"
            pairs[f"{a}_{b}"] = {"role": role} | {
                pol: zone_change(cube[i], cube[i + 1], masks, threshold)
                for pol, cube in pols.items()
            }
        coherence = coherence_by_zone(
            RAW_DIR, stack["id"], terrain_dir, names, config["radar"]["coherence_low"]
        )
        result["stacks"][stack["id"]] = {
            "track": stack["track"],
            "dates": dates,
            "pairs": pairs,
            "coherence": coherence,
        }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "nisar-zones.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    result = run(
        json.loads(CONFIG_FILE.read_text()),
        json.loads(EVENT_FILE.read_text()),
        Settings().data_dir,
        TERRAIN_DIR,
        OUT_DIR,
    )
    log.info("Stacks analysed: %s", list(result["stacks"]))


if __name__ == "__main__":
    main()
