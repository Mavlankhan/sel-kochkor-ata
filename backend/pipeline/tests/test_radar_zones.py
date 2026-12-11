"""Radar change per zone: the scene shift is measured on 'elsewhere' and removed first."""

import numpy as np

from pipeline.radar_zones import zone_change


def test_scene_shift_is_removed_and_local_change_counted_per_zone() -> None:
    before = np.full((40, 40), -12.0)
    after = before + 1.0  # the whole scene brightens by 1 dB (moisture, calibration)
    after[:, :10] += 5.0  # the corridor brightens 5 dB more
    corridor = np.zeros((40, 40), bool)
    corridor[:, :10] = True
    masks = {"corridor_A|all": corridor, "elsewhere|all": ~corridor}

    out = zone_change(before, after, masks, threshold_db=3.0)

    assert abs(out["scene_shift_db"] - 1.0) < 0.05
    # 3x3 smoothing blurs one column at the corridor edge; the bulk is counted
    assert out["cells"]["corridor_A|all"]["brighter_pct"] > 85
    assert out["cells"]["elsewhere|all"]["brighter_pct"] < 5
    assert out["cells"]["corridor_A|all"]["darker_pct"] == 0.0
