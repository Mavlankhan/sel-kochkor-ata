"""Random placements of a real shape: an unusual patch is rare among the placements."""

import numpy as np

from pipeline.false_places import placements


def test_a_patch_unlike_its_surroundings_is_rare_among_placements() -> None:
    values = np.zeros((200, 200))
    values[90:110, 90:110] = -1.0  # the real patch changed, nothing else did
    real = np.zeros((200, 200), bool)
    real[90:110, 90:110] = True
    allowed = ~real

    res = placements(
        real,
        real,
        allowed,
        lambda m: float(values[m].mean()),
        cell_m=20.0,
        rng=np.random.default_rng(0),
        min_offset_m=600,
    )

    assert res["observed"] == -1.0
    assert res["placements"] == 100
    assert res["share_at_least_as_extreme"] == 0.0
