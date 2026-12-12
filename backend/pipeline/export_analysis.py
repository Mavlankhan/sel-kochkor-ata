"""Exports the event-level analyses (not tied to one image stack) into data/web/analysis/:
the JSON tables of every measure and the terrain outlines as GeoJSON for the map.

Called by pipeline.export_static; can also run alone:

    uv run --group pipeline python -m pipeline.export_analysis
"""

import json
import shutil
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

DERIVED_DIR = REPO_ROOT / "data" / "derived"
WEB_DIR = REPO_ROOT / "data" / "web"
CONFIG_FILE = REPO_ROOT / "data" / "config" / "analysis.json"
# derived file → published name; a missing input is skipped and reported, never faked
TABLES = {
    "terrain/terrain.json": "terrain.json",
    "s2/s2-change.json": "s2-change.json",
    "s1/s1-change.json": "s1-change.json",
    "nisar-zones/nisar-zones.json": "nisar-zones.json",
    "rain/rain.json": "rain.json",
    "exposure/exposure-zones.json": "exposure-zones.json",
    "settlements/settlement-zones.json": "settlement-zones.json",
    "settlements/settlements.geojson": "settlements.geojson",
    "false-corridors/false-corridors.json": "false-corridors.json",
    "false-places/false-places.json": "false-places.json",
}
# stack id (data/event.json) whose result is this published table
STACK_OF_TABLE = {
    "terrain.json": "kochkor-ata-terrain",
    "s2-change.json": "kochkor-ata-s2",
    "s1-change.json": "kochkor-ata-s1-t005",
    "rain.json": "kochkor-ata-imerg",
    "exposure-zones.json": "kochkor-ata-osm",
}
OUTLINES = {"basins": "basins.geojson", "corridors": "corridors.geojson", "bands": "bands.geojson"}
log = get_logger("export")


def outlines(raster: Path, names: dict[int, str], decimals: int = 5) -> dict[str, Any]:
    """Label raster → GeoJSON polygons, one feature per label (sai)."""
    import rasterio
    from rasterio.features import shapes

    with rasterio.open(raster) as src:
        labels, transform = src.read(1), src.transform
    features = []
    for label, name in names.items():
        mask = labels == label
        if not mask.any():
            continue
        polys = [
            geom
            for geom, value in shapes(labels.astype(np.uint8), mask=mask, transform=transform)
            if value == label
        ]
        coords = [
            [
                [[round(x, decimals), round(y, decimals)] for x, y in ring]
                for ring in p["coordinates"]
            ]
            for p in polys
        ]
        features.append(
            {
                "type": "Feature",
                "properties": {"sai": name},
                "geometry": {"type": "MultiPolygon", "coordinates": coords},
            }
        )
    return {"type": "FeatureCollection", "features": features}


def export_analysis(derived_dir: Path, out_dir: Path, config_file: Path) -> dict[str, list[str]]:
    target = out_dir / "analysis"
    target.mkdir(parents=True, exist_ok=True)
    written, missing = [], []
    for source, name in TABLES.items():
        if (derived_dir / source).is_file():
            shutil.copyfile(derived_dir / source, target / name)
            written.append(name)
        else:
            missing.append(source)
    shutil.copyfile(config_file, target / "config.json")  # every threshold the site shows
    written.append("config.json")
    terrain = derived_dir / "terrain"
    if (terrain / "terrain.json").is_file():
        sais = json.loads((terrain / "terrain.json").read_text())["sais"]
        names = {sai["label"]: name for name, sai in sais.items()}
        for raster, name in OUTLINES.items():
            (target / name).write_text(json.dumps(outlines(terrain / f"{raster}.tif", names)))
            written.append(name)
    shade = derived_dir / "terrain" / "hillshade.png"
    if shade.is_file():
        (out_dir / "layers" / "terrain").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(shade, out_dir / "layers" / "terrain" / "hillshade.png")
        written.append("layers/terrain/hillshade.png")
    for source in missing:
        log.warning("not exported (not computed yet): %s", source)
    return {
        "written": written,
        "missing": missing,
        "ready_stacks": [STACK_OF_TABLE[n] for n in written if n in STACK_OF_TABLE],
    }


def main() -> None:
    configure_logging()
    result = export_analysis(DERIVED_DIR, WEB_DIR, CONFIG_FILE)
    log.info("analysis/: %s", result["written"])


if __name__ == "__main__":
    main()
