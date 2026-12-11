# Exploratory only: priority-flood fill + D8 accumulation on a 2x-downsampled DEM.
import sys, heapq, json, numpy as np, rasterio
with rasterio.open(sys.argv[1]) as s: z = s.read(1).astype("f8"); T = s.transform
z = z[: z.shape[0]//2*2, : z.shape[1]//2*2].reshape(z.shape[0]//2, 2, z.shape[1]//2, 2).mean((1, 3))
T = T * T.scale(2, 2); H, W = z.shape
D = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
# priority flood (Barnes 2014) -> filled surface with epsilon gradient, record receiver
f = z.copy(); done = np.zeros_like(z, bool); rec = -np.ones((H, W), np.int64); pq = []
for r in range(H):
    for c in (0, W-1): heapq.heappush(pq, (f[r,c], r, c)); done[r,c] = True
for c in range(W):
    for r in (0, H-1):
        if not done[r,c]: heapq.heappush(pq, (f[r,c], r, c)); done[r,c] = True
order = []
while pq:
    h, r, c = heapq.heappop(pq); order.append(r*W+c)
    for dr, dc in D:
        rr, cc = r+dr, c+dc
        if 0 <= rr < H and 0 <= cc < W and not done[rr,cc]:
            done[rr,cc] = True; f[rr,cc] = max(f[rr,cc], h + 1e-4); rec[rr,cc] = r*W+c
            heapq.heappush(pq, (f[rr,cc], rr, cc))
acc = np.ones(H*W); recf = rec.ravel()
for i in reversed(order):
    j = recf[i]
    if j >= 0: acc[j] += acc[i]
acc = acc.reshape(H, W)
cell = (2/3600*111.32)**2*np.cos(np.radians(41.05))
np.save("acc2.npy", acc); np.save("rec2.npy", rec); json.dump(list(T)[:6], open("T2.json","w"))
def rc(lon, lat): c, r = ~T*(lon, lat); return int(r), int(c)
def ll(r, c): x, y = T*(c+0.5, r+0.5); return y, x
for lat in (41.10, 41.085, 41.07, 41.055, 41.04, 41.025):
    r = rc(72.4, lat)[0]; c0 = rc(72.42, lat)[1]; c1 = rc(72.53, lat)[1]; row = acc[r, c0:c1]; out = []
    for i in range(len(row)):
        if row[i]*cell > 2 and row[i] == row[max(0,i-4):i+5].max():
            out.append(f"{ll(r,c0+i)[1]:.4f}:{row[i]*cell:.0f}km2")
    print(f"lat {lat}: " + "  ".join(out))
