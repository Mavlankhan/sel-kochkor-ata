import sys, numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.merge import merge
W,S,E,N = 72.25, 40.95, 72.75, 41.45
tiles = []
for lat in (40, 41):
    name = f"Copernicus_DSM_COG_10_N{lat:02d}_00_E072_00_DEM"
    tiles.append(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif")
srcs = [rasterio.open(t) for t in tiles]
arr, tr = merge(srcs, bounds=(W,S,E,N))
prof = srcs[0].profile; prof.update(height=arr.shape[1], width=arr.shape[2], transform=tr, driver="GTiff", compress="deflate")
prof.pop("blockxsize",None); prof.pop("blockysize",None); prof.pop("tiled",None)
with rasterio.open(sys.argv[1], "w", **prof) as d: d.write(arr)
print(arr.shape, float(arr.min()), float(arr.max()))
