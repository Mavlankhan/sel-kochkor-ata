"""terrain-RGB encoding and XYZ tile maths (no network)."""

import numpy as np

from pipeline.terrain3d import decode_rgb, encode_rgb, tile_bounds, tiles_for


def test_terrain_rgb_round_trips_to_a_tenth_of_a_metre() -> None:
    heights = np.array([[0.0, 512.34, 3564.7, -12.3]])

    back = decode_rgb(encode_rgb(heights))

    assert np.allclose(back, heights, atol=0.05)


def test_tiles_cover_the_bbox() -> None:
    bbox = (72.40, 41.00, 72.63, 41.32)
    tiles = tiles_for(bbox, 12)
    bounds = [tile_bounds(12, x, y) for x, y in tiles]

    assert min(b[0] for b in bounds) <= bbox[0] and max(b[2] for b in bounds) >= bbox[2]
    assert min(b[1] for b in bounds) <= bbox[1] and max(b[3] for b in bounds) >= bbox[3]
    assert len(tiles) < 30  # a few tiles, not a pyramid of the world
