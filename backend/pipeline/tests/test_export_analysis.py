"""Event-level export: tables copied, missing inputs reported (never faked), outlines written."""

import json
from pathlib import Path

import numpy as np
import rasterio
from affine import Affine

from pipeline.export_analysis import export_analysis


def _label_raster(path: Path) -> None:
    labels = np.zeros((4, 4), np.uint8)
    labels[1:3, 1:3] = 1
    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=4,
        width=4,
        count=1,
        dtype="uint8",
        crs="EPSG:4326",
        transform=Affine(0.01, 0, 72.0, 0, -0.01, 41.1),
    ) as dst:
        dst.write(labels, 1)


def test_tables_outlines_and_missing(tmp_path: Path) -> None:
    derived, web = tmp_path / "derived", tmp_path / "web"
    (derived / "terrain").mkdir(parents=True)
    (derived / "terrain" / "terrain.json").write_text(json.dumps({"sais": {"A": {"label": 1}}}))
    for name in ("basins", "corridors", "bands"):
        _label_raster(derived / "terrain" / f"{name}.tif")
    config = tmp_path / "analysis.json"
    config.write_text("{}")

    result = export_analysis(derived, web, config)

    assert "terrain.json" in result["written"] and "config.json" in result["written"]
    assert "s2/s2-change.json" in result["missing"]
    assert result["ready_stacks"] == ["kochkor-ata-terrain"]
    corridors = json.loads((web / "analysis" / "corridors.geojson").read_text())
    assert corridors["features"][0]["properties"] == {"sai": "A"}
