import sys, numpy as np
from pysheds.grid import Grid
g = Grid.from_raster(sys.argv[1]); dem = g.read_raster(sys.argv[1])
dem = g.fill_depressions(g.fill_pits(dem)); dem = g.resolve_flats(dem)
fd = g.flowdir(dem); acc = g.accumulation(fd)
A = np.asarray(acc); T = g.affine
cell_km2 = (30*0.75)**2/1e6*1.0  # ~1 arcsec: 30.9 m N-S, ~23.3 m E-W at 41N
cell_km2 = (1/3600*111.32)*(1/3600*111.32*np.cos(np.radians(41.05)))
np.save("acc.npy", A); np.save("fd.npy", np.asarray(fd))
def rc(lon,lat): c,r = ~T*(lon,lat); return int(r),int(c)
def ll(r,c): x,y = T*(c+0.5,r+0.5); return y,x
for lat in (41.10, 41.08, 41.06, 41.04, 41.025):
    r,_ = rc(72.4,lat); c0=rc(72.43,lat)[1]; c1=rc(72.53,lat)[1]
    row = A[r, c0:c1]; out=[]
    for i in range(1,len(row)-1):
        if row[i]*cell_km2>1.0 and row[i]>=row[i-1] and row[i]>=row[i+1] and row[i]==row[max(0,i-5):i+6].max():
            y,x = ll(r,c0+i); out.append(f"{x:.4f}:{row[i]*cell_km2:.1f}km2")
    print(f"lat {lat}: ", "  ".join(out))
