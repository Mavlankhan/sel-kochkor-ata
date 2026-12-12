"""Sketch asset (not site code): S2 16.07 true colour over Kochkor-Ata with brightened built-up
pixels (11.07 -> 16.07, threshold from config) and the outline of sai corridor A."""

import json
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, binary_erosion

sys.path.insert(0, "backend")
from app.core.config import REPO_ROOT  # noqa: E402
from pipeline.sentinel2 import RAW_DIR, indices, read_scene, reflectance  # noqa: E402
from pipeline.zones import WORLDCOVER, on_grid  # noqa: E402

ev = json.loads((REPO_ROOT / "data/event.json").read_text())
cfg = json.loads((REPO_ROOT / "data/config/analysis.json").read_text())
bbox = tuple(ev["bbox_change"])
a, b = read_scene("2026-07-11", bbox, RAW_DIR), read_scene("2026-07-16", bbox, RAW_DIR)
meta, shape = b["meta"], b["blue"].shape
off = bool(b["meta"]["boa_offset_applied"])
rgb = np.dstack([reflectance(b[k], off) for k in ("red", "green", "blue")])
rgb = np.clip((rgb / 0.30) ** (1 / 1.6), 0, 1)
grey = rgb.mean(-1, keepdims=True)
rgb = 0.55 * rgb + 0.45 * grey  # desaturate so the signal colour carries the meaning
va, _, ca = indices(a)
vb, _, cb = indices(b)
built = on_grid("/vsicurl/" + WORLDCOVER, meta, shape) == 50
corr = on_grid(REPO_ROOT / "data/derived/terrain/corridors.tif", meta, shape)
bright = ca & cb & built & ((vb - va) > cfg["optical"]["brightening_threshold"])
img = (rgb * 255).astype(np.uint8)
img[bright] = (194, 65, 12)  # signal colour
edge = (corr == 1) & ~binary_erosion(corr == 1, iterations=2)
edge = binary_dilation(edge, iterations=1)
img[edge] = (17, 20, 24)
# crop to Kochkor-Ata + Kurulush (rows/cols from the 10 m grid: lon 72.44-72.52, lat 41.01-41.09)
t = meta["transform"]
from rasterio.warp import transform as tf  # noqa: E402

xs, ys = tf("EPSG:4326", meta["crs"], [72.44, 72.52], [41.09, 41.01])
c0, c1 = int((xs[0] - t[2]) / t[0]), int((xs[1] - t[2]) / t[0])
r0, r1 = int((ys[0] - t[5]) / t[4]), int((ys[1] - t[5]) / t[4])
im = Image.fromarray(img[r0:r1, c0:c1]).resize(((c1 - c0) * 2, (r1 - r0) * 2), Image.NEAREST)
ImageDraw.Draw(im)
out = REPO_ROOT / "docs/design/assets/hero-map-s2-0716.png"
im.save(out)
print(out, im.size, "bright built-up px in crop:", int(bright[r0:r1, c0:c1].sum()))
