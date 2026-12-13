"""How unusual is the coherence drop on built-up land in sai corridor A? The corridor's exact
shape is moved to random positions (translations) over the change area; for each position the
same statistic is computed on built-up pixels it covers outside every real corridor. The share
of placements whose drop is at least the observed one is reported (a permutation-style check
that keeps the shape, width and spatial correlation of the real corridor, unlike a pixel
bootstrap).

    uv run --group pipeline python -m pipeline.false_corridors

Statistic: mean coherence of the pair across the event minus mean coherence of the pair just
before it, over built-up pixels (ESA WorldCover class 50) inside the mask.
"""

import json
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger
from pipeline.nisar_zones import RAW_DIR
from pipeline.zones import WORLDCOVER, on_grid

EVENT_FILE = REPO_ROOT / "data" / "event.json"
TERRAIN_DIR = REPO_ROOT / "data" / "derived" / "terrain"
OUT_DIR = REPO_ROOT / "data" / "derived" / "false-corridors"
BUILT_UP = 50
PLACEMENTS = 100
MAX_SHIFT_M = 4000.0
MIN_SHARE = 0.5  # a placement counts only if it covers ≥ half the real corridor's built-up pixels
SEED = 20260713
METHOD = (
    "corridor A shape moved to random translations; mean coherence change (event pair minus "
    "pair before) on built-up pixels outside real corridors, compared with the real corridor"
)
log = get_logger("false-corridors")


def load_pair(stack: str, ref: str, sec: str) -> tuple[NDArray[np.floating], dict[str, Any]]:
    path = next(
        p
        for p in (RAW_DIR / stack).glob("*GUNW*.npz")
        if f"_{ref.replace('-', '')}T" in p.name and f"_{sec.replace('-', '')}T" in p.name
    )
    with np.load(path) as z:
        coh, x, y, epsg = (
            z["coherence_values"].astype("f8"),
            z["coherence_x"],
            z["coherence_y"],
            int(z["epsg"]),
        )
    dx, dy = float(x[1] - x[0]), float(y[1] - y[0])
    return coh, {
        "crs": f"EPSG:{epsg}",
        "transform": [dx, 0.0, float(x[0]) - dx / 2, 0.0, dy, float(y[0]) - dy / 2],
    }


def shifted(mask: NDArray[np.bool_], dr: int, dc: int) -> NDArray[np.bool_]:
    """mask moved by (dr, dc) cells; what leaves the grid is dropped."""
    out = np.zeros_like(mask)
    h, w = mask.shape
    if abs(dr) >= h or abs(dc) >= w:
        return out
    rows_src = slice(max(-dr, 0), h - max(dr, 0))
    cols_src = slice(max(-dc, 0), w - max(dc, 0))
    rows_dst = slice(max(dr, 0), h - max(-dr, 0))
    cols_dst = slice(max(dc, 0), w - max(-dc, 0))
    out[rows_dst, cols_dst] = mask[rows_src, cols_src]
    return out


def drop(before: NDArray[np.floating], during: NDArray[np.floating], m: NDArray[np.bool_]) -> float:
    ok = m & np.isfinite(before) & np.isfinite(during)
    return float(during[ok].mean() - before[ok].mean())


def test_stack(
    stack: str,
    pair_before: tuple[str, str],
    pair_event: tuple[str, str],
    terrain_dir: Path,
    rng: np.random.Generator,
) -> dict[str, Any]:
    before, meta = load_pair(stack, *pair_before)
    during, _ = load_pair(stack, *pair_event)
    shape = before.shape
    corridors = on_grid(terrain_dir / "corridors.tif", meta, shape)
    built = on_grid("/vsicurl/" + WORLDCOVER, meta, shape) == BUILT_UP
    real = (corridors == 1) & built  # label 1 = sai A (pipeline.terrain sorts outlets A, C, D)
    observed = drop(before, during, real)
    free = built & (corridors == 0)
    cell = abs(meta["transform"][0])
    max_px = int(MAX_SHIFT_M / cell)
    corridor_a = corridors == 1
    drops: list[float] = []
    # where each counted placement went (the shift of corridor A on the ground, in the grid's
    # CRS), so the map can draw the same 100 copies
    shifts: list[dict[str, float]] = []
    tries = 0
    while len(drops) < PLACEMENTS and tries < 50 * PLACEMENTS:
        tries += 1
        dr, dc = (int(v) for v in rng.integers(-max_px, max_px + 1, size=2))
        if abs(dr) * cell < 600 and abs(dc) * cell < 600:
            continue  # too close: would overlap the real corridor's neighbourhood
        m = shifted(corridor_a, dr, dc) & free
        if m.sum() < MIN_SHARE * real.sum():
            continue
        drops.append(drop(before, during, m))
        shifts.append(
            {
                "east_m": round(dc * meta["transform"][0], 1),
                "north_m": round(dr * meta["transform"][4], 1),
                "drop": round(drops[-1], 3),
            }
        )
    arr = np.array(drops)
    return {
        "pair_before": list(pair_before),
        "pair_event": list(pair_event),
        "observed_drop": round(observed, 3),
        "real_pixels": int(real.sum()),
        "placements": len(drops),
        "tries": tries,
        "share_at_least_as_low": round(float((arr <= observed).mean()), 3) if drops else None,
        "placement_drop_median": round(float(np.median(arr)), 3) if drops else None,
        "placement_drop_p5_p95": [round(float(np.percentile(arr, q)), 3) for q in (5, 95)]
        if drops
        else None,
        "crs": meta["crs"],
        "positions": shifts,
    }


def run(event: dict[str, Any], terrain_dir: Path, out_dir: Path) -> dict[str, Any]:
    rng = np.random.default_rng(SEED)
    stacks = {s["id"]: s for s in event["stacks"] if s["sensor"] == "NISAR"}
    result: dict[str, Any] = {
        "method": METHOD,
        "seed": SEED,
        "max_shift_m": MAX_SHIFT_M,
        "min_share": MIN_SHARE,
        "stacks": {},
    }
    for sid, stack in stacks.items():
        d = stack["dates"]
        i = d.index(stack["event_pair"][0])
        result["stacks"][sid] = test_stack(
            sid, (d[i - 1], d[i]), (d[i], d[i + 1]), terrain_dir, rng
        )
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "false-corridors.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    configure_logging()
    result = run(json.loads(EVENT_FILE.read_text()), TERRAIN_DIR, OUT_DIR)
    for sid, r in result["stacks"].items():
        log.info("%s: %s", sid, r)


if __name__ == "__main__":
    main()
