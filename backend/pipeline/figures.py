"""Static map figures for the printed report and the slides (no WebGL needed): all on one
Web Mercator view of central Kochkor-Ata, from the layers already in data/web/.

    uv run --group pipeline python -m pipeline.figures      # writes data/web/figures/

- s2-before.jpg / s2-after.jpg: Sentinel-2 true colour; "after" with the brightened built-up
  pixels; both with the sai A corridor outline and settlement boundaries
- coherence.jpg: NISAR coherence drop across the event (track 092D) over a grey S2 image
- terrain.jpg: hillshade with the three catchments and corridors (relief view)
- index.json: what each figure shows, its dates and sources
"""

import json
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray
from PIL import Image

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

WEB = REPO_ROOT / "data" / "web"
TERRAIN = REPO_ROOT / "data" / "derived" / "terrain"
SETTLEMENTS = REPO_ROOT / "data" / "derived" / "settlements" / "settlements.tif"
OUT = WEB / "figures"
VIEW = (72.447, 41.012, 72.517, 41.082)  # central Kochkor-Ata, Kurulush, east Boston
WIDTH = 1600  # px of the view's width
INK = (17, 20, 24, 255)
WHITE = (255, 255, 255, 255)
SIGNAL = (194, 65, 12, 255)
SAI_RGB = {1: (194, 65, 12), 2: (75, 83, 96), 3: (29, 95, 168)}
STACK = "kochkor-ata-nisar-092d"
log = get_logger("figures")


def merc(lon: float, lat: float) -> tuple[float, float]:
    r = 6378137.0
    return np.radians(lon) * r, r * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def view_grid(view: tuple[float, float, float, float], width: int) -> tuple[Any, tuple[int, int]]:
    import rasterio

    x0, y0 = merc(view[0], view[1])
    x1, y1 = merc(view[2], view[3])
    res = (x1 - x0) / width
    height = int(round((y1 - y0) / res))
    return rasterio.Affine(res, 0, x0, 0, -res, y1), (height, width)


def warp_image(
    path: Path, corners: list[list[float]], dst: Any, shape: tuple[int, int], nearest: bool
) -> NDArray[np.uint8]:
    """An RGB(A) image placed by lon/lat corners (MapLibre convention) onto the view grid."""
    import rasterio
    from rasterio.warp import Resampling, reproject

    img = np.asarray(Image.open(path).convert("RGBA"))
    (w, n), (e, _), (_, s) = corners[0], corners[1], corners[2]
    x0, y1 = merc(w, n)
    x1, y0 = merc(e, s)
    src = rasterio.Affine((x1 - x0) / img.shape[1], 0, x0, 0, -(y1 - y0) / img.shape[0], y1)
    out = np.zeros((*shape, 4), np.uint8)
    for b in range(4):
        reproject(
            img[..., b],
            out[..., b],
            src_transform=src,
            src_crs="EPSG:3857",
            dst_transform=dst,
            dst_crs="EPSG:3857",
            resampling=Resampling.nearest if nearest else Resampling.bilinear,
        )
    return out


def labels(path: Path, dst: Any, shape: tuple[int, int]) -> NDArray[np.uint8]:
    import rasterio
    from rasterio.warp import Resampling, reproject

    out = np.zeros(shape, np.uint8)
    with rasterio.open(path) as src:
        reproject(
            src.read(1),
            out,
            src_transform=src.transform,
            src_crs=src.crs,
            dst_transform=dst,
            dst_crs="EPSG:3857",
            resampling=Resampling.nearest,
        )
    return out


def edges(mask: NDArray[np.bool_], width: int) -> NDArray[np.bool_]:
    from scipy.ndimage import binary_dilation, binary_erosion

    edge = mask & ~np.asarray(binary_erosion(mask), dtype=bool)
    return np.asarray(binary_dilation(edge, iterations=width), dtype=bool)


def over(base: NDArray[np.uint8], top: NDArray[np.uint8]) -> NDArray[np.uint8]:
    a = top[..., 3:4] / 255.0
    out = base.copy()
    out[..., :3] = (top[..., :3] * a + base[..., :3] * (1 - a)).astype(np.uint8)
    return out


def grey(img: NDArray[np.uint8], amount: float) -> NDArray[np.uint8]:
    g = img[..., :3].mean(-1, keepdims=True)
    out = img.copy()
    out[..., :3] = (img[..., :3] * (1 - amount) + g * amount).astype(np.uint8)
    return out


def outline(
    img: NDArray[np.uint8], corridor_a: NDArray[np.bool_], towns: NDArray[np.uint8]
) -> NDArray[np.uint8]:
    out = img.copy()
    for t in np.unique(towns[towns > 0]):
        e = edges(towns == t, 1)
        dash = ((np.indices(e.shape).sum(0) // 10) % 2) == 0
        out[e & dash] = WHITE
    out[edges(corridor_a, 2)] = INK
    return out


def run(web: Path, out: Path) -> dict[str, Any]:
    out.mkdir(parents=True, exist_ok=True)
    dst, shape = view_grid(VIEW, WIDTH)
    s2 = json.loads((web / "layers/s2/index.json").read_text())
    before = s2["layers"][s2["layers"]["brightened_built_up"]["from"]]
    after = s2["layers"][s2["layers"]["brightened_built_up"]["to"]]
    corr = labels(TERRAIN / "corridors.tif", dst, shape)
    towns = labels(SETTLEMENTS, dst, shape)
    a = corr == 1
    img_b = warp_image(web / before["file"], s2["corners"], dst, shape, nearest=False)
    img_a = warp_image(web / after["file"], s2["corners"], dst, shape, nearest=False)
    mask = warp_image(
        web / s2["layers"]["brightened_built_up"]["file"], s2["corners"], dst, shape, nearest=True
    )
    Image.fromarray(outline(img_b, a, towns)).convert("RGB").save(
        out / "s2-before.jpg", quality=88, optimize=True
    )
    Image.fromarray(outline(over(grey(img_a, 0.35), mask), a, towns)).convert("RGB").save(
        out / "s2-after.jpg", quality=88, optimize=True
    )

    site = json.loads((web / f"sites/{STACK}.json").read_text())
    layer = next(lyr for lyr in site["event_story"]["layers"] if lyr["id"] == "coherence_change")
    frame = layer["frames"][0]
    coh = warp_image(
        web / f"sites/{STACK}" / frame["file"], site["corners"], dst, shape, nearest=True
    )
    base = grey(img_a, 1.0)
    base[..., :3] = (base[..., :3] * 0.6 + 255 * 0.4).astype(np.uint8)  # light grey backdrop
    Image.fromarray(outline(over(base, coh), a, towns)).convert("RGB").save(
        out / "coherence.jpg", quality=88, optimize=True
    )

    terrain = json.loads((web / "analysis/terrain.json").read_text())
    tv = tuple(terrain["bbox_relief"])
    tdst, tshape = view_grid(tv, 1200)
    shade = warp_image(
        web / terrain["hillshade"]["file"],
        terrain["hillshade"]["corners"],
        tdst,
        tshape,
        nearest=False,
    )
    basins = labels(TERRAIN / "basins.tif", tdst, tshape)
    tcorr = labels(TERRAIN / "corridors.tif", tdst, tshape)
    ttowns = labels(SETTLEMENTS, tdst, tshape)
    timg = shade.copy()
    for k, rgb in SAI_RGB.items():
        m = basins == k
        timg[m, :3] = (timg[m, :3] * 0.65 + np.array(rgb) * 0.35).astype(np.uint8)
        timg[edges(m, 1)] = (*rgb, 255)
    timg[edges(tcorr > 0, 1)] = INK
    for t in np.unique(ttowns[ttowns > 0]):
        timg[edges(ttowns == t, 1)] = INK
    Image.fromarray(timg).convert("RGB").save(out / "terrain.jpg", quality=88, optimize=True)

    index = {
        "view_lonlat": VIEW,
        "figures": {
            "s2-before": {
                "file": "figures/s2-before.jpg",
                "date": s2["layers"]["brightened_built_up"]["from"],
                "source": f"Sentinel-2 L2A {before['scene']} (ESA Copernicus)",
            },
            "s2-after": {
                "file": "figures/s2-after.jpg",
                "date": s2["layers"]["brightened_built_up"]["to"],
                "source": f"Sentinel-2 L2A {after['scene']} (ESA Copernicus), ESA WorldCover 2021",
            },
            "coherence": {
                "file": "figures/coherence.jpg",
                "from": frame["from"],
                "to": frame["to"],
                "source": "NISAR L2 GUNW, CRID P05023 provisional (NASA/ISRO, ASF DAAC), "
                "track 092 D",
                "legend": layer["legend"],
            },
            "terrain": {
                "file": "figures/terrain.jpg",
                "source": "Copernicus DEM GLO-30 (© DLR/Airbus); OSM",
            },
        },
        "overlays": "black line: sai A corridor (DEM); dashed: settlement boundaries "
        "(OpenStreetMap)",
    }
    (out / "index.json").write_text(json.dumps(index, indent=2) + "\n")
    return index


def main() -> None:
    configure_logging()
    run(WEB, OUT)
    log.info("Wrote %s", OUT)


if __name__ == "__main__":
    main()
