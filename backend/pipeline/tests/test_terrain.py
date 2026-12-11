"""Terrain routing on synthetic relief (no network): a tilted plane with two valleys."""

import numpy as np

from pipeline.terrain import distance_m, downstream_path, main_channel, route, snap, upstream

# 1 arc-second grid at 41 N, north up
T = (1 / 3600, 0.0, 72.0, 0.0, -1 / 3600, 41.1)


def _two_valleys(rows: int = 120, cols: int = 100) -> np.ndarray:
    """Slopes down to the south; two V-shaped valleys at columns 30 and 70."""
    y = np.arange(rows)[:, None] * 1.0
    x = np.arange(cols)[None, :] * 1.0
    plane = 500.0 - 2.0 * y
    valleys = np.minimum(np.abs(x - 30), np.abs(x - 70)) * 1.5
    return plane + valleys + 0.001 * x  # tiny tilt breaks ties without making flats


def test_each_valley_drains_its_own_half() -> None:
    flow = route(_two_valleys(), T)
    west = upstream(flow, *snap(flow, *_lonlat(115, 30)))
    east = upstream(flow, *snap(flow, *_lonlat(115, 70)))

    assert not (west & east).any()
    # the divide sits at column 50: each basin keeps to its side of it
    assert west[:, :51].sum() > 0.98 * west.sum()
    assert east[:, 50:].sum() > 0.98 * east.sum()
    # and each holds roughly half the plane
    assert 0.35 < west.mean() < 0.6 and 0.35 < east.mean() < 0.6


def test_accumulation_grows_downstream_along_the_valley() -> None:
    flow = route(_two_valleys(), T)
    path = downstream_path(flow, *snap(flow, *_lonlat(5, 30)))
    areas = [flow.acc_km2[r, c] for r, c in path]

    assert len(path) > 100
    assert all(b >= a for a, b in zip(areas, areas[1:], strict=False))


def test_corridor_is_a_buffer_around_the_main_channel_only() -> None:
    flow = route(_two_valleys(), T)
    r, c = snap(flow, *_lonlat(115, 30))
    dist = distance_m(flow, main_channel(flow, upstream(flow, r, c), min_area_km2=0.05), 41.05)
    lane = dist <= 60

    cols = np.nonzero(lane[60])[0]
    assert cols.size > 0
    assert abs(cols.mean() - 30) < 2  # centred on the valley
    assert cols.max() - cols.min() < 10  # ~2 x 60 m at ~23 m per column


def _lonlat(row: int, col: int) -> tuple[float, float]:
    return T[2] + (col + 0.5) * T[0], T[5] + (row + 0.5) * T[4]


def test_reference_ring_lies_beside_the_corridor_not_on_it() -> None:
    flow = route(_two_valleys(), T)
    r, c = snap(flow, *_lonlat(115, 30))
    dist = distance_m(flow, main_channel(flow, upstream(flow, r, c), min_area_km2=0.05), 41.05)
    lane, ring = dist <= 60, (dist > 120) & (dist <= 240)

    assert not (lane & ring).any()
    cols = np.nonzero(ring[60])[0]
    # both sides of the valley at column 30, ~5-10 columns away
    assert (cols < 30).any() and (cols > 30).any()
    assert np.abs(cols - 30).min() >= 5
