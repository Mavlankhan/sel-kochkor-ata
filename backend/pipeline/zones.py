"""Zones shared by every change measure: sai corridors, reference bands beside them and
"elsewhere", each split by ESA WorldCover 2021 land cover. Rasters from pipeline.terrain are
resampled (nearest) onto whatever grid a sensor uses."""

from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

WORLDCOVER = (
    "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
    "ESA_WorldCover_10m_2021_v200_N39E072_Map.tif"
)
COVERS = {"all": None, "built_up": 50, "cropland": 40}  # ESA WorldCover 2021 classes


def on_grid(
    source: str | Path, meta: dict[str, Any], shape: tuple[int, int], fill: int = 0
) -> NDArray[np.uint8]:
    """A categorical raster (terrain labels, WorldCover) resampled onto the S2 grid."""
    import rasterio
    from rasterio.warp import Resampling, reproject
    from rasterio.windows import from_bounds

    dst_transform = rasterio.Affine(*meta["transform"])
    out = np.full(shape, fill, np.uint8)
    with rasterio.open(source) as src:
        # read only a window around the S2 grid (WorldCover tiles are 3° x 3°)
        from rasterio.warp import transform_bounds

        left, top = dst_transform.c, dst_transform.f
        right, bottom = left + dst_transform.a * shape[1], top + dst_transform.e * shape[0]
        w, s, e, n = transform_bounds(meta["crs"], src.crs, left, bottom, right, top)
        window = from_bounds(w - 0.01, s - 0.01, e + 0.01, n + 0.01, src.transform)
        reproject(
            src.read(1, window=window, boundless=True, fill_value=fill),
            out,
            src_transform=src.window_transform(window),
            src_crs=src.crs,
            dst_transform=dst_transform,
            dst_crs=meta["crs"],
            resampling=Resampling.nearest,
        )
    return out


def strata(
    corridors: NDArray[np.uint8],
    bands: NDArray[np.uint8],
    cover: NDArray[np.uint8],
    names: dict[int, str],
) -> dict[str, NDArray[np.bool_]]:
    """Named masks: corridor_X / band_X per sai, and elsewhere (neither), each by land cover."""
    zones: dict[str, NDArray[np.bool_]] = {"elsewhere": (corridors == 0) & (bands == 0)}
    for label, name in names.items():
        zones[f"corridor_{name}"] = corridors == label
        zones[f"band_{name}"] = bands == label
    masks: dict[str, NDArray[np.bool_]] = {}
    for zone, zmask in zones.items():
        for cover_name, cls in COVERS.items():
            masks[f"{zone}|{cover_name}"] = zmask if cls is None else zmask & (cover == cls)
    return masks
