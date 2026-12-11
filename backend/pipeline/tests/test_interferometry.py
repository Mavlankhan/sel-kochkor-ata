import numpy as np
import pytest

from pipeline.interferometry import (
    MIN_COHERENCE,
    los_cm,
    prepare_pair_layers,
    remove_height_trend,
)

WAVELENGTH = 0.2384  # NISAR L-band, metres


def test_phase_converts_to_centimetres_toward_the_satellite_positive() -> None:
    # MintPy's convention for NISAR: range change = -phase * wavelength / (4π).
    assert los_cm(np.array([np.pi]), WAVELENGTH)[0] == pytest.approx(-100 * WAVELENGTH / 4)
    assert los_cm(np.array([-np.pi]), WAVELENGTH)[0] == pytest.approx(100 * WAVELENGTH / 4)


def test_each_pair_is_referenced_to_the_site_median() -> None:
    phase = np.full((1, 10, 10), 5.0)
    phase[0, 0, 0] = 5.0 + np.pi  # one pixel moved
    coherence = np.full((1, 10, 10), 0.9)

    _, los, _ = prepare_pair_layers(coherence, phase, WAVELENGTH)

    assert los[0, 5, 5] == pytest.approx(0.0)
    assert los[0, 0, 0] == pytest.approx(-100 * WAVELENGTH / 4)


def test_low_coherence_hides_motion_but_keeps_coherence() -> None:
    phase = np.zeros((1, 4, 4))
    coherence = np.full((1, 4, 4), 0.9)
    coherence[0, 0, 0] = MIN_COHERENCE / 2

    coh, los, _ = prepare_pair_layers(coherence, phase, WAVELENGTH)

    assert np.isnan(los[0, 0, 0]) and not np.isnan(los[0, 1, 1])
    assert coh[0, 0, 0] == pytest.approx(MIN_COHERENCE / 2)


def _ramp_dem(size: int = 40) -> np.ndarray:
    return np.tile(np.linspace(1500.0, 3000.0, size), (size, 1))  # 1.5 km of relief


def test_height_correlated_delay_is_removed() -> None:
    dem = _ramp_dem()
    los = 0.002 * dem - 4.0  # 2 cm per km of height: troposphere, not motion

    corrected, slope = remove_height_trend(los, dem)

    assert slope == pytest.approx(2.0)
    assert np.allclose(corrected, 0.0, atol=1e-9)


def test_mudflow_is_excluded_from_the_fit_and_survives() -> None:
    dem = _ramp_dem()
    los = 0.002 * dem
    corridor = np.zeros(dem.shape, dtype=bool)
    corridor[10:20, 10:20] = True
    los[corridor] -= 5.0  # the mudflow moved 5 cm away from the satellite

    corrected, slope = remove_height_trend(los, dem, exclude=corridor)

    assert slope == pytest.approx(2.0)
    assert corrected[corridor] == pytest.approx(-5.0)
    assert np.allclose(corrected[~corridor], 0.0, atol=1e-9)


def test_flat_site_is_left_alone() -> None:
    dem = np.full((40, 40), 1000.0)
    los = np.random.default_rng(0).normal(size=dem.shape)

    corrected, slope = remove_height_trend(los, dem)

    assert slope is None
    assert corrected is los


def test_pairs_report_their_troposphere_slope() -> None:
    dem = _ramp_dem()
    phase = np.stack([np.zeros(dem.shape), -0.001 * dem])  # second pair has a height trend
    coherence = np.full(phase.shape, 0.9)

    _, los, slopes = prepare_pair_layers(coherence, phase, WAVELENGTH, dem=dem)

    assert slopes[0] == pytest.approx(0.0, abs=1e-9)
    assert slopes[1] is not None and slopes[1] > 0
    assert np.allclose(los[1], 0.0, atol=1e-9)
