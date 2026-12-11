"""Sentinel-2 change inside/outside corridors on synthetic scenes (no network)."""

import numpy as np

from pipeline.sentinel2 import pair_stats, reflectance


def _scene(visible: float, ndvi_red: float, shape: tuple[int, int] = (10, 10)) -> dict:
    dn = np.full(shape, int(visible * 10000), np.uint16)
    red = np.full(shape, int(ndvi_red * 10000), np.uint16)
    nir = np.full(shape, int(0.4 * 10000), np.uint16)
    return {
        "blue": dn.copy(),
        "green": dn.copy(),
        "red": red,
        "nir": nir,
        "scl": np.full(shape, 4, np.uint8),
        "meta": {"boa_offset_applied": True},
    }


def test_reflectance_removes_the_l2a_offset_only_when_not_already_applied() -> None:
    dn = np.array([1000, 2000, 0], np.uint16)

    assert np.allclose(reflectance(dn, offset_applied=False)[:2], [0.0, 0.1])
    assert np.allclose(reflectance(dn, offset_applied=True)[:2], [0.1, 0.2])
    assert np.isnan(reflectance(dn, offset_applied=True)[2])  # DN 0 = no data


def test_brightening_is_counted_per_zone() -> None:
    before = _scene(0.10, 0.10)
    after = _scene(0.10, 0.10)
    zones = np.zeros((10, 10), np.uint8)
    zones[:, :3] = 1  # a corridor: the first three columns
    for band in ("blue", "green", "red"):
        after[band][:, :3] = 2000  # +0.1 reflectance in the corridor only

    stats = pair_stats(before, after, zones, {1: "corridor_A"}, bright_thr=0.03, ndvi_thr=0.1)

    assert stats["zones"]["corridor_A"]["brightened_pct"] == 100.0
    assert stats["zones"]["outside"]["brightened_pct"] == 0.0


def test_cloudy_pixels_are_left_out() -> None:
    before = _scene(0.10, 0.10)
    after = _scene(0.30, 0.10)
    after["scl"][:5] = 9  # high-probability cloud on half the scene
    zones = np.zeros((10, 10), np.uint8)

    stats = pair_stats(before, after, zones, {}, bright_thr=0.03, ndvi_thr=0.1)

    assert stats["clear_pct"] == 50.0
    assert stats["zones"]["outside"]["pixels"] == 50
