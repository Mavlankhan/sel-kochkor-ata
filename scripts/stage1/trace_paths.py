# Follow pysheds D8 flow paths from upstream points of basins A, C, D and report where they leave the fan.
import numpy as np
from pysheds.grid import Grid
p = "data/raw/dem/dem.tif"; g = Grid.from_raster(p); dem = g.read_raster(p)
fdr = g.flowdir(g.resolve_flats(g.fill_depressions(g.fill_pits(dem)))); fd = np.asarray(fdr); T = g.affine
acc = np.asarray(g.accumulation(fdr)); cell = (1/3600*111.32)**2*np.cos(np.radians(41.05))
step = {64: (-1, 0), 128: (-1, 1), 1: (0, 1), 2: (1, 1), 4: (1, 0), 8: (1, -1), 16: (0, -1), 32: (-1, -1)}
starts = {"A": (72.495, 41.19), "C": (72.445, 41.17), "D": (72.565, 41.22)}
for name, (lon, lat) in starts.items():
    c, r = ~T*(lon, lat); r, c = int(r), int(c); path = []
    for _ in range(20000):
        x, y = T*(c+0.5, r+0.5); path.append((round(y, 3), round(x, 4), round(acc[r, c]*cell, 1)))
        d = fd[r, c]
        if d not in step: break
        dr, dc = step[d]; r, c = r+dr, c+dc
        if not (0 <= r < fd.shape[0] and 0 <= c < fd.shape[1]): break
    cross = []
    for lat_ in (41.15, 41.10, 41.08, 41.06, 41.04, 41.025, 41.00):
        hit = next((pt for pt in path if abs(pt[0]-lat_) < 0.0003), None)
        cross.append(f"{lat_}:{hit[1]}({hit[2]}km2)" if hit else f"{lat_}:-")
    print(name, "start", (lat, lon), "lon at lat ->", "  ".join(cross), "| end", path[-1])
