"""Shifting a mask and the coherence-drop statistic (no network)."""

import numpy as np

from pipeline.false_corridors import drop, shifted


def test_shifted_moves_the_mask_and_clips_at_the_edge() -> None:
    m = np.zeros((5, 5), bool)
    m[0, 0] = m[4, 4] = True

    out = shifted(m, 1, 1)

    assert out[1, 1] and out.sum() == 1  # (4, 4) fell off the grid


def test_drop_is_event_minus_before_over_the_mask() -> None:
    before = np.full((3, 3), 0.8)
    during = np.full((3, 3), 0.8)
    during[0] = 0.5
    mask = np.zeros((3, 3), bool)
    mask[0] = True

    assert abs(drop(before, during, mask) + 0.3) < 1e-9


def test_shifted_handles_negative_and_off_grid_shifts() -> None:
    m = np.zeros((4, 4), bool)
    m[2, 3] = True

    assert shifted(m, -2, -3)[0, 0]
    assert not shifted(m, 10, 0).any()
    assert not shifted(m, 0, -9).any()
