"""Interferogram pairs → coherence and line-of-sight motion on the site grid.

Sign: MintPy's convention for NISAR, range change = -phase x wavelength / (4π), so positive
centimetres mean the ground moved TOWARD the satellite and negative ones AWAY from it.
"""

import datetime as dt
from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

Array = NDArray[np.floating]

# Below this the phase is mostly noise: motion is left blank there, coherence is still shown.
MIN_COHERENCE = 0.3


def los_cm(phase_rad: Array, wavelength_m: float) -> Array:
    return -phase_rad * wavelength_m / (4 * np.pi) * 100.0


# The height fit needs enough pixels and enough relief to mean anything.
MIN_FIT_PIXELS = 200
MIN_FIT_RELIEF_M = 100.0


def remove_height_trend(
    los: Array, dem: Array, exclude: NDArray[np.bool_] | None = None
) -> tuple[Array, float | None]:
    """One pair's LOS (cm) minus a straight-line fit of LOS against height (m).

    In mountains the wet troposphere delays the signal more over valleys than over ridges,
    which looks like motion that follows the terrain. A per-pair linear fit on pixels away
    from the mudflow (`exclude`) removes that part. Returns (corrected, slope in cm/km);
    the slope is None and los is returned as is when there is too little data or relief."""
    ok = np.isfinite(los) & np.isfinite(dem)
    if exclude is not None:
        ok &= ~exclude
    if ok.sum() < MIN_FIT_PIXELS or np.ptp(dem[ok]) < MIN_FIT_RELIEF_M:
        return los, None
    slope, intercept = np.polyfit(dem[ok], los[ok], 1)
    return los - (slope * dem + intercept), float(slope) * 1000.0


def prepare_pair_layers(
    coherence: Array,
    phase_rad: Array,
    wavelength_m: float,
    dem: Array | None = None,
    exclude: NDArray[np.bool_] | None = None,
) -> tuple[Array, Array, list[float | None]]:
    """coherence, phase: (pairs, rows, cols) on the site grid; dem: (rows, cols) heights in
    metres on the same grid. Returns (coherence, los_cm, troposphere slope cm/km per pair).

    With a DEM, each pair first loses its elevation-correlated troposphere (see
    remove_height_trend). Unwrapped phase has an arbitrary offset per pair, so each pair is
    then referenced to the median over the site: we assume most of a few-km site did not
    move in 12 days.
    """
    los = los_cm(phase_rad, wavelength_m)
    los = np.where(coherence >= MIN_COHERENCE, los, np.nan)
    slopes: list[float | None] = []
    for i in range(los.shape[0]):
        slope = None
        if dem is not None:
            los[i], slope = remove_height_trend(los[i], dem, exclude)
        slopes.append(slope)
        if np.isfinite(los[i]).any():
            los[i] -= np.nanmedian(los[i])
    return coherence, los, slopes


@dataclass(frozen=True)
class PairLayers:
    """Consecutive pairs on the site grid, ready to draw. los_cm is per pair, not summed."""

    pairs: list[tuple[dt.date, dt.date]]
    coherence: Array  # (pairs, rows, cols), 0..1, NaN = no data
    los_cm: Array  # (pairs, rows, cols), + toward the satellite, NaN = blank
