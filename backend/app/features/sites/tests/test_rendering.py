import numpy as np

from app.features.sites.rendering import change_masks, change_rgba


def _speckled(base_db: float, rng: np.random.Generator, looks: int = 8) -> np.ndarray:
    linear = 10 ** (base_db / 10) * rng.gamma(looks, 1 / looks, size=(200, 200))
    return 10 * np.log10(linear)


def test_speckle_alone_is_not_reported_as_change() -> None:
    # Two images of the same unchanged surface differ only by radar speckle.
    rng = np.random.default_rng(0)
    before, after = _speckled(-9.0, rng), _speckled(-9.0, rng)

    coloured = change_rgba(before, after)[..., 3] > 0

    assert coloured.mean() < 0.01


def test_real_change_survives_the_smoothing() -> None:
    rng = np.random.default_rng(1)
    before = _speckled(-9.0, rng)
    after = _speckled(-9.0, rng)
    after[50:150, 50:150] -= 12.0  # a block that became water

    alpha = change_rgba(before, after)[..., 3]

    assert (alpha[60:140, 60:140] > 0).mean() > 0.99


def test_scene_wide_shift_is_removed_not_reported_as_change() -> None:
    # Wetter soil or a calibration offset brightens every pixel by the same amount.
    rng = np.random.default_rng(2)
    before = _speckled(-9.0, rng)
    after = _speckled(-9.0, rng) + 3.5

    masks = change_masks(before, after)

    assert abs(masks.shift_db - 3.5) < 0.3
    assert (masks.darker | masks.brighter).mean() < 0.01


def test_local_patch_is_found_on_top_of_a_scene_wide_shift() -> None:
    rng = np.random.default_rng(3)
    before = _speckled(-9.0, rng)
    after = _speckled(-9.0, rng) - 3.5  # whole scene darker
    after[80:120, 80:120] += 6.0 + 3.5  # one patch 6 dB brighter than the rest

    masks = change_masks(before, after)

    assert (masks.brighter[85:115, 85:115]).mean() > 0.99
    assert (masks.darker | masks.brighter).mean() < 0.06


def test_reference_area_sets_the_shift() -> None:
    before = np.zeros((50, 50))
    after = np.full((50, 50), 4.0)
    after[:, 25:] = 0.0  # right half unchanged; left half +4 dB
    reference = np.zeros((50, 50), dtype=bool)
    reference[:, 30:] = True  # stable area inside the unchanged half

    masks = change_masks(before, after, reference=reference)

    assert masks.shift_db == 0.0
    assert masks.brighter[:, :20].all()


def test_shift_stays_on_the_background_when_half_the_scene_changes() -> None:
    # A flood over 45% of the scene must not become the "typical" change.
    rng = np.random.default_rng(4)
    before = _speckled(-9.0, rng)
    after = _speckled(-9.0, rng) + 1.0  # slightly wetter everywhere
    after[:, :90] -= 14.0  # the flooded columns

    masks = change_masks(before, after)

    assert abs(masks.shift_db - 1.0) < 0.3
    assert masks.darker[:, 2:88].mean() > 0.99
    assert masks.brighter.mean() < 0.01
