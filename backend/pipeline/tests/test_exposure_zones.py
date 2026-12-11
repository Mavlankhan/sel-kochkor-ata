"""Buildings and roads per zone on a tiny synthetic grid (no network)."""

import numpy as np
import pytest
from affine import Affine

from pipeline.exposure_zones import count, haversine_km

T = Affine(0.01, 0, 72.0, 0, -0.01, 41.1)  # 0.01° cells, north-west corner at (72.0, 41.1)


def test_haversine_one_hundredth_degree_of_latitude() -> None:
    assert haversine_km((72.0, 41.0), (72.0, 41.01)) == pytest.approx(1.112, abs=0.002)


def test_buildings_by_centroid_and_roads_by_segment() -> None:
    corridors = np.array([[1, 0, 0]], np.uint8)
    bands = np.array([[0, 1, 0]], np.uint8)

    def square(lon: float) -> list[dict[str, float]]:
        return [
            {"lon": lon + dx, "lat": 41.095 + dy} for dx, dy in ((0, 0), (0.002, 0), (0.002, 0.002))
        ]

    osm = {
        "elements": [
            {"tags": {"building": "yes"}, "geometry": square(72.003)},  # corridor
            {"tags": {"building": "yes"}, "geometry": square(72.013)},  # band
            {"tags": {"building": "yes"}, "geometry": square(72.023)},  # elsewhere
            {
                "tags": {"highway": "residential"},
                "geometry": [{"lon": 72.001, "lat": 41.095}, {"lon": 72.009, "lat": 41.095}],
            },
        ]
    }

    zones = count(osm, corridors, bands, T, {1: "A"})

    assert zones["corridor_A"]["buildings"] == 1
    assert zones["band_A"]["buildings"] == 1
    assert zones["elsewhere"]["buildings"] == 1
    assert zones["corridor_A"]["roads_km"] == pytest.approx(0.67, abs=0.01)
