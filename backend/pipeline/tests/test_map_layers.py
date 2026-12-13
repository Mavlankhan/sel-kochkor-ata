"""Map layer helpers: outline simplification keeps rings closed and drops near-straight points."""

from pipeline.map_layers import _map_rings, _simplify


def test_simplify_drops_points_on_a_straight_edge_and_keeps_the_ring_closed() -> None:
    ring = [[0.0, 0.0], [50.0, 0.1], [100.0, 0.0], [100.0, 100.0], [0.0, 100.0], [0.0, 0.0]]

    out = _simplify(ring, tol=1.0)

    assert [50.0, 0.1] not in out
    assert out[0] == out[-1]
    assert len(out) == 5


def test_map_rings_turns_a_polygon_into_a_multipolygon() -> None:
    poly = {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}

    out = _map_rings(poly, lambda r: [[x + 1, y] for x, y in r])

    assert out["type"] == "MultiPolygon"
    assert out["coordinates"][0][0][0] == [1, 0]
