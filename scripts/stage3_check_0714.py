"""Stage 3, step 1: is the NISAR 092D granule of 14.07 (product accuracy F = forecast orbit and
pointing) usable? Crops 20.06, 02.07, 14.07, 26.07 GCOV over the change bbox and compares
backscatter statistics: whole-scene shift, range (column) trend and data validity."""

import json
import sys

import numpy as np

sys.path.insert(0, "backend")
from app.core.config import ENV_FILE, REPO_ROOT  # noqa: E402
from pipeline.prepare_nisar import load_manifest  # noqa: E402
from pipeline.remote_crop import crop_granule, load_earthdata_env  # noqa: E402

import os  # noqa: E402

load_earthdata_env(ENV_FILE, os.environ)
site = next(s for s in load_manifest().sites if s.id == "kochkor-ata-nisar-092d")
crops = [crop_granule(g, site.bbox, REPO_ROOT / "data" / "raw" / site.id, collection=site.collection) for g in site.granules]
out = {}
db = {}
for c in crops:
    d = c.acquired.date().isoformat()
    hh = 10 * np.log10(c.power["HH"]); hv = 10 * np.log10(c.power["HV"])
    db[d] = hh
    v = np.isfinite(hh)
    out[d] = {"granule": c.granule_id, "epsg": c.epsg, "shape": list(hh.shape), "valid_pct": round(100 * v.mean(), 2),
              "hh_median_db": round(float(np.nanmedian(hh)), 2), "hv_median_db": round(float(np.nanmedian(hv)), 2)}
dates = sorted(db)
for a, b in zip(dates, dates[1:]):
    diff = db[b] - db[a]
    # column-wise median difference ~ range direction for a near-north-south track in UTM
    col = np.nanmedian(diff, axis=0)
    x = np.arange(col.size); m = np.isfinite(col)
    slope = np.polyfit(x[m], col[m], 1)[0] * col.size if m.sum() > 10 else float("nan")
    out[f"{a}->{b}"] = {"median_diff_db": round(float(np.nanmedian(diff)), 2), "std_diff_db": round(float(np.nanstd(diff)), 2),
                        "across_columns_trend_db": round(float(slope), 2),
                        "pct_abs_gt_3db": round(float(100 * np.nanmean(np.abs(diff) > 3)), 1)}
print(json.dumps(out, indent=1))
(REPO_ROOT / "data" / "cache" / "nisar-qa" / "check-0714.json").write_text(json.dumps(out, indent=1))


def subpixel_shift(a: np.ndarray, b: np.ndarray) -> tuple[float, float]:
    """Phase-correlation shift of b relative to a (pixels), with parabolic sub-pixel peak."""
    a = np.nan_to_num(a - np.nanmean(a)); b = np.nan_to_num(b - np.nanmean(b))
    F = np.fft.fft2(a) * np.conj(np.fft.fft2(b)); r = np.fft.ifft2(F / (np.abs(F) + 1e-9)).real
    i, j = np.unravel_index(r.argmax(), r.shape)
    def para(m, c, p): return 0.5 * (m - p) / (m - 2 * c + p) if (m - 2 * c + p) != 0 else 0.0
    di = i + para(r[i - 1, j], r[i, j], r[(i + 1) % r.shape[0], j]); dj = j + para(r[i, j - 1], r[i, j], r[i, (j + 1) % r.shape[1]])
    if di > r.shape[0] / 2: di -= r.shape[0]
    if dj > r.shape[1] / 2: dj -= r.shape[1]
    return round(float(di), 2), round(float(dj), 2)


ref = "2026-07-02"
shifts = {d: subpixel_shift(db[ref], db[d]) for d in dates if d != ref}
print("shift vs 02.07 (rows, cols) in pixels of", round(float(abs(crops[0].x[1] - crops[0].x[0])), 1), "m:", shifts)
out["shift_vs_2026-07-02_px"] = shifts
(REPO_ROOT / "data" / "cache" / "nisar-qa" / "check-0714.json").write_text(json.dumps(out, indent=1))
