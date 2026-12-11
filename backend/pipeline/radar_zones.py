"""Radar backscatter change per zone (corridors, reference bands, elsewhere x land cover), for
any sensor once its dates sit on one grid. Shared by Sentinel-1 (OPERA RTC) and NISAR GCOV.

The scene shift (whole-scene brightening or darkening from soil moisture or calibration) is
measured on "elsewhere" only and removed before the ±threshold test, the same rule the change
images use (app.features.sites.rendering.change_masks)."""

from typing import Any

import numpy as np
from numpy.typing import NDArray

from app.features.sites.rendering import change_masks


def zone_change(
    before_db: NDArray[np.floating],
    after_db: NDArray[np.floating],
    masks: dict[str, NDArray[np.bool_]],
    threshold_db: float,
) -> dict[str, Any]:
    reference = masks.get("elsewhere|all")
    cm = change_masks(before_db, after_db, threshold_db, reference=reference)
    valid = np.isfinite(cm.diff)
    out: dict[str, Any] = {"scene_shift_db": round(cm.shift_db, 2), "cells": {}}
    for name, mask in masks.items():
        m = valid & mask
        n = int(m.sum())
        out["cells"][name] = {
            "pixels": n,
            "darker_pct": round(float(100 * cm.darker[m].mean()), 2) if n else None,
            "brighter_pct": round(float(100 * cm.brighter[m].mean()), 2) if n else None,
            "median_change_db": round(float(np.median(cm.diff[m] - cm.shift_db)), 2) if n else None,
        }
    return out
