import json, numpy as np, rasterio
from affine import Affine
from PIL import Image, ImageDraw, ImageFont
acc = np.load("acc2.npy"); rec = np.load("rec2.npy"); T = Affine(*json.load(open("T2.json"))); H, W = acc.shape
cell = (2/3600*111.32)**2*np.cos(np.radians(41.05))
def rc(lon, lat): c, r = ~T*(lon, lat); return int(r), int(c)
def ll(r, c): x, y = T*(c+0.5, r+0.5); return x, y
def snap(lon, lat, k=4):
    r, c = rc(lon, lat); w = acc[r-k:r+k+1, c-k:c+k+1]; i = np.unravel_index(w.argmax(), w.shape); return r-k+i[0], c-k+i[1]
outlets = {"A": (72.4742, 41.025), "C": (72.4486, 41.025), "D": (72.5114, 41.025)}
recf = rec.ravel(); lab = np.zeros(H*W, np.int8)
# label by walking each cell downstream (memoised via topological order from acc sort)
order = np.argsort(-acc.ravel(), kind="stable")[::-1]  # small acc first? need downstream-first:
order = np.argsort(acc.ravel())[::-1]                    # large acc (downstream) first
ids = {}
for k, (lon, lat) in enumerate(outlets.items(), 1):
    pass
for k, name in enumerate(outlets, 1):
    r, c = snap(*outlets[name]); ids[name] = (k, r*W+c, acc[r, c]*cell); lab[r*W+c] = k
for i in order:
    j = recf[i]
    if lab[i] == 0 and j >= 0 and lab[j] > 0: lab[i] = lab[j]
lab = lab.reshape(H, W)
res = {}
for name, (k, idx, a) in ids.items():
    rr, cc = np.nonzero(lab == k); x0, y1 = ll(rr.min(), cc.min()); x1, y0 = ll(rr.max(), cc.max())
    # main channel: from outlet go upstream along max-acc donor
    res[name] = dict(outlet=[round(v,4) for v in ll(*divmod(idx, W))], area_km2=round(float(a),1), bbox=[round(x0,3), round(y0,3), round(x1,3), round(y1,3)])
print(json.dumps(res, indent=1))
np.save("lab.npy", lab)
# overview PNG: hillshade + basins + channels + settlements
with rasterio.open("dem/dem.tif") as s: z = s.read(1).astype("f8")
z = z[:z.shape[0]//2*2, :z.shape[1]//2*2].reshape(H, 2, W, 2).mean((1, 3))
gy, gx = np.gradient(z, 60.0); sl = np.pi/2 - np.arctan(np.hypot(gx, gy)); asp = np.arctan2(-gx, gy)
hs = np.sin(np.radians(45))*np.sin(sl) + np.cos(np.radians(45))*np.cos(sl)*np.cos(np.radians(315) - asp)
g = (np.clip(hs, 0, 1)*200 + 40).astype(np.uint8); img = np.stack([g]*3, -1).astype(float)
cols = {1: (230, 80, 60), 2: (60, 120, 230), 3: (60, 170, 90)}
for k, col in cols.items(): m = lab == k; img[m] = img[m]*0.55 + np.array(col)*0.45
ch = acc*cell > 1.0; img[ch] = (20, 40, 160)
im = Image.fromarray(img.astype(np.uint8)); d = ImageDraw.Draw(im)
setl = {"Kochkor-Ata": (72.4653, 41.0277, 72.5033, 41.1039), "Kurulush": (72.4606, 41.0150, 72.4778, 41.0378), "Boston": (72.4314, 41.0295, 72.4734, 41.0549), "Mombekov": (72.3942, 41.0358, 72.4319, 41.0610)}
for n, (a, b, c2, e) in setl.items():
    r0, c0 = rc(a, e); r1, c1 = rc(c2, b); d.rectangle([c0, r0, c1, r1], outline=(0, 0, 0), width=2); d.text((c0+2, r0+2), n, fill=(0, 0, 0))
for name, (k, idx, a) in ids.items():
    r, c = divmod(idx, W); d.ellipse([c-5, r-5, c+5, r+5], fill=(255, 255, 0), outline=(0, 0, 0)); d.text((c+7, r-6), f"{name} {a:.0f} km2", fill=(0, 0, 0))
for lat in (41.0, 41.1, 41.2, 41.3, 41.4):
    r = rc(72.3, lat)[0]; d.text((2, r), f"{lat:.1f}N", fill=(0, 0, 0)); d.line([0, r, 12, r], fill=(0, 0, 0))
for lon in (72.3, 72.4, 72.5, 72.6, 72.7):
    c = rc(lon, 41.2)[1]; d.text((c, H-14), f"{lon:.1f}E", fill=(0, 0, 0)); d.line([c, H-16, c, H], fill=(0, 0, 0))
im = im.crop((250, 200, 750, 820)).resize((750, 930)); im.save("overview.png"); print(im.size)
