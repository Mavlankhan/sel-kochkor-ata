"""IMERG grid indexing and catchment weights (no network)."""

from pipeline.rain_event import cell_index, cell_window


def test_cell_index_matches_the_imerg_grid() -> None:
    # Kochkor-Ata (72.48 E, 41.04 N) sits in the cell 72.4-72.5 E, 41.0-41.1 N
    assert cell_index(72.48, 41.04) == (2524, 1310)
    # OPeNDAP on 13.07 returned centres lon 72.35, lat 40.95 for indices 2523 / 1309
    assert cell_index(72.35, 40.95) == (2523, 1309)


def test_cell_window_covers_the_bbox() -> None:
    lons, lats = cell_window((72.40, 41.00, 72.63, 41.32))

    assert (lons.start, lons.stop) == (2524, 2527)
    assert (lats.start, lats.stop) == (1310, 1314)
