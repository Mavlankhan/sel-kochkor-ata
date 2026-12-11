# Exploratory: read S2 L2A windows (TCI + SCL) over the settlements for given items, render side by side.
import json, sys, urllib.request, numpy as np, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
from PIL import Image, ImageDraw
BB = (72.39, 41.00, 72.53, 41.11)
ids = sys.argv[1:]
SCL = {0:"nodata",1:"saturated",2:"dark",3:"cloud_shadow",4:"veg",5:"bare",6:"water",7:"unclassified",8:"cloud_med",9:"cloud_high",10:"cirrus",11:"snow"}
tiles = []
for i in ids:
    it = json.load(urllib.request.urlopen(f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{i}"))
    out = {}
    for key in ("visual", "scl"):
        with rasterio.open(it["assets"][key]["href"]) as s:
            w = from_bounds(*transform_bounds("EPSG:4326", s.crs, *BB), s.transform)
            out[key] = s.read(window=w, boundless=True, fill_value=0)
    scl = out["scl"][0]; n = scl.size; h = np.bincount(scl.ravel(), minlength=12)
    cloud = (h[3]+h[8]+h[9]+h[10]) / max(n - h[0], 1) * 100
    print(i, it["properties"]["datetime"], f"AOI cloud+shadow+cirrus {cloud:.1f}%", {SCL[k]: round(h[k]/n*100,1) for k in range(12) if h[k]})
    rgb = np.moveaxis(out["visual"], 0, -1)
    im = Image.fromarray(rgb).resize((560, int(560*rgb.shape[0]/rgb.shape[1]))); ImageDraw.Draw(im).text((6,6), f"{i[4:]}  cloud {cloud:.0f}%", fill=(255,255,0))
    tiles.append(im)
W = sum(t.width for t in tiles); Hh = max(t.height for t in tiles); canvas = Image.new("RGB", (W, Hh))
x = 0
for t in tiles: canvas.paste(t, (x, 0)); x += t.width
canvas.save("s2_compare.png"); print(canvas.size)
