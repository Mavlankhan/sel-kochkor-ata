# Exploratory: full-resolution (10 m) S2 true colour over Kochkor-Ata for two dates + brightness difference.
import json, sys, urllib.request, numpy as np, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
from PIL import Image, ImageDraw
BB = (72.455, 41.015, 72.535, 41.105)
def read(item_id, key):
    it = json.load(urllib.request.urlopen(f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{item_id}"))
    with rasterio.open(it["assets"][key]["href"]) as s:
        w = from_bounds(*transform_bounds("EPSG:4326", s.crs, *BB), s.transform)
        return s.read(window=w, boundless=True, fill_value=0), s.window_transform(w), s.crs
a, Ta, crs = read(sys.argv[1], "visual"); b, _, _ = read(sys.argv[2], "visual")
A = np.moveaxis(a, 0, -1).astype(float); B = np.moveaxis(b, 0, -1).astype(float)
d = B.mean(-1) - A.mean(-1)  # brighter after = positive (fresh mud/silt is usually brighter than gardens)
dimg = np.zeros(A.shape, np.uint8); dimg[..., 0] = np.clip(d*4, 0, 255); dimg[..., 2] = np.clip(-d*4, 0, 255)
print("brightness change, mean/std/p99:", round(d.mean(), 1), round(d.std(), 1), round(float(np.percentile(d, 99)), 1))
from rasterio.warp import transform
def px(lon, lat):
    x, y = transform("EPSG:4326", crs, [lon], [lat]); c, r = ~Ta*(x[0], y[0]); return c, r
tiles = []
for img, label in ((A, sys.argv[1][4:-6]), (B, sys.argv[2][4:-6]), (dimg, "brighter red / darker blue")):
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)); dr = ImageDraw.Draw(im)
    # D8 / pysheds channel crossings for A and D (lon at lat), from scripts/stage1
    for lon, lat, t in ((72.4832, 41.06, "A"), (72.4729, 41.04, "A"), (72.4965, 41.08, "A"), (72.4903, 41.07, "D8:D"), (72.5168, 41.06, "py:D"), (72.4626, 41.06, "C")):
        c, r = px(lon, lat); dr.ellipse([c-3, r-3, c+3, r+3], outline=(255, 255, 0)); dr.text((c+5, r-5), t, fill=(255, 255, 0))
    dr.text((4, 4), label, fill=(255, 255, 0)); tiles.append(im)
W = sum(t.width for t in tiles); H = tiles[0].height; cv = Image.new("RGB", (W, H))
x = 0
for t in tiles: cv.paste(t, (x, 0)); x += t.width
cv.save(sys.argv[3]); print(cv.size)
