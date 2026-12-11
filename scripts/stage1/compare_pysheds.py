# Compare pysheds catchments (full 1" DEM) with the exploratory numpy D8 (2" DEM) for outlets A, C, D.
import json, numpy as np
from pysheds.grid import Grid
from affine import Affine
from PIL import Image
dem_path = "data/raw/dem/dem.tif"
g = Grid.from_raster(dem_path); dem = g.read_raster(dem_path)
dem = g.resolve_flats(g.fill_depressions(g.fill_pits(dem)))
fd = g.flowdir(dem); acc = g.accumulation(fd); A = np.asarray(acc); T = g.affine
cell = (1/3600*111.32)**2*np.cos(np.radians(41.05))
lab_d8 = np.load("data/raw/dem/lab.npy"); T2 = Affine(*json.load(open("data/raw/dem/T2.json")))
# pysheds outlets = where its own flow paths cross 41.04 N (from trace_paths.py); D8 labels stay 1=A, 2=C, 3=D
outlets = {"A": (72.4729, 41.04, 1), "C": (72.4560, 41.04, 2), "D": (72.5229, 41.04, 3)}  # D: pysheds channel runs ~1.2 km east of the D8 one
H, W = A.shape; up = np.zeros((H, W), np.int8); res = {}
for name, (lon, lat, k) in outlets.items():
    c, r = ~T*(lon, lat); r, c = int(r), int(c); k_ = 2  # outlets already sit on pysheds channels
    w = A[r-k_:r+k_+1, c-k_:c+k_+1]; i = np.unravel_index(w.argmax(), w.shape); r, c = r-k_+i[0], c-k_+i[1]
    print(name, "snapped", [round(v, 4) for v in T*(c+0.5, r+0.5)])
    # xytype="coordinate" snaps to the wrong cell here (gives ~0 km2); row/col indices are exact
    m = np.asarray(g.catchment(x=c, y=r, fdir=fd, xytype="index")).astype(bool)
    # D8 mask upsampled to the 1" grid
    d8 = np.kron(lab_d8 == k, np.ones((2, 2), bool)); d8 = np.pad(d8, ((0, H-d8.shape[0]), (0, W-d8.shape[1])))
    inter = (m & d8).sum(); union = (m | d8).sum()
    res[name] = dict(pysheds_km2=round(m.sum()*cell, 1), d8_km2=round(d8.sum()*cell, 1), iou=round(inter/union, 3),
                     only_pysheds_km2=round((m & ~d8).sum()*cell, 1), only_d8_km2=round((d8 & ~m).sum()*cell, 1))
    up[m] = k
print(json.dumps(res, indent=1, ensure_ascii=False))
np.save("data/raw/dem/lab_pysheds.npy", up)
# difference picture: grey = both agree, red = only pysheds, blue = only D8 (cropped to basins)
d8full = np.kron(lab_d8, np.ones((2, 2), np.int8)); d8full = np.pad(d8full, ((0, H-d8full.shape[0]), (0, W-d8full.shape[1])))
img = np.full((H, W, 3), 255, np.uint8)
img[(up > 0) & (d8full > 0)] = (170, 170, 170); img[(up > 0) & (d8full == 0)] = (220, 40, 40); img[(up == 0) & (d8full > 0)] = (40, 80, 220)
img[(up > 0) & (d8full > 0) & (up != d8full)] = (240, 160, 0)
Image.fromarray(img[400:1640, 500:1500]).resize((500, 620)).save("docs/figures/basins-pysheds-vs-d8.png")
