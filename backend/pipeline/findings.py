"""The site's and the report's conclusions, built from the exported tables so every number in
them is a number in data/web/ (never typed by hand).

    uv run --group pipeline python -m pipeline.findings     # after pipeline.export_static

Texts (RU/EN, with {placeholders}) live in data/content/findings-text.json. This module
fills data/web/analysis/findings.json with, per finding, the texts and every value with the
file#key it comes from and the decimals to show. The website formats the values; a test
re-reads each one from its source.
"""

import datetime as dt
import json
import re
from pathlib import Path
from typing import Any

from app.core.config import REPO_ROOT
from app.core.logging import configure_logging, get_logger

WEB_DIR = REPO_ROOT / "data" / "web"
TEXT_FILE = REPO_ROOT / "data" / "content" / "findings-text.json"
LOCAL_OFFSET_H = 6  # Asia/Bishkek, no daylight saving
log = get_logger("findings")

SZ = "analysis/settlement-zones.json"
FC = "analysis/false-corridors.json"
FP = "analysis/false-places.json"
NZ = "analysis/nisar-zones.json"
RAIN = "analysis/rain.json"
KA = "Кочкор-Ата"
T092 = "kochkor-ata-nisar-092d"
T156 = "kochkor-ata-nisar-156a"


def at(web: Path, ref: str) -> Any:
    """Value at "file.json#key/key/…" under data/web/ (list items by index)."""
    file, _, path = ref.partition("#")
    value: Any = json.loads((web / file).read_text())
    for key in path.split("/") if path else []:
        value = value[int(key)] if isinstance(value, list) else value[key]
    return value


def val(value: Any, source: str, digits: int | None = None) -> dict[str, Any]:
    if digits is not None:
        value = round(value, digits) if digits > 0 else int(round(value))
    return {"value": value, "digits": digits, "source": source}


def ref(web: Path, path: str, digits: int | None = None, scale: float = 1.0) -> dict[str, Any]:
    note = f" × {scale:g}" if scale != 1.0 else ""
    return val(at(web, path) * scale, path + note, digits)


def _start(name: str) -> dt.datetime:
    """First UTC timestamp in a granule or scene name (…_20260714T140946…)."""
    m = re.search(r"_(\d{8}T\d{6})", name)
    if m is None:
        raise ValueError(f"no timestamp in {name}")
    return dt.datetime.strptime(m.group(1), "%Y%m%dT%H%M%S").replace(tzinfo=dt.UTC)


def hours_after(web: Path, name: str) -> float:
    t_event = dt.datetime.fromisoformat(at(web, "event.json#time_utc").replace("Z", "+00:00"))
    return (_start(name) - t_event).total_seconds() / 3600


def first_after(web: Path, site: str) -> str:
    for acq in at(web, f"sites/{site}.json#acquisitions"):
        if hours_after(web, acq["granule_id"]) > 0:
            return acq["granule_id"]
    raise ValueError(f"{site}: no acquisition after the event")


def _sai_a(web: Path) -> dict[str, Any]:
    def coh(track: str, pair: str) -> dict[str, Any]:
        return ref(web, f"{SZ}#coherence/{track}/{pair}/{KA}|corridor_A/mean", 2)

    return {
        "s2_event": ref(web, f"{SZ}#s2/event/{KA}|corridor_A/brightened_pct", 1),
        "s2_control": ref(web, f"{SZ}#s2/control/{KA}|corridor_A/brightened_pct", 1),
        "s2_band": ref(web, f"{SZ}#s2/event/{KA}|band_A/brightened_pct", 1),
        "coh092_before": coh(T092, "2026-06-20_2026-07-02"),
        "coh092_event": coh(T092, "2026-07-02_2026-07-14"),
        "coh156_before": coh(T156, "2026-06-25_2026-07-07"),
        "coh156_event": coh(T156, "2026-07-07_2026-07-19"),
        "fc092": ref(web, f"{FC}#stacks/{T092}/share_at_least_as_low", 0, scale=100),
        "fc156": ref(web, f"{FC}#stacks/{T156}/share_at_least_as_low", 0, scale=100),
    }


def _window(web: Path) -> dict[str, Any]:
    s1 = at(web, "analysis/s1-change.json#scenes/2026-07-18/scenes/0")
    g092, g156 = first_after(web, T092), first_after(web, T156)
    timing = "(acquisition time in the granule or scene name) − event.json#time_utc"
    pair = f"{NZ}#stacks/{T092}/pairs/2026-07-02_2026-07-14/HH/cells"
    return {
        "h092": val(hours_after(web, g092), f"sites/{T092}.json#acquisitions {timing}", 0),
        "d_s1": val(hours_after(web, s1) / 24, f"analysis/s1-change.json#scenes {timing}", 1),
        "d156": val(hours_after(web, g156) / 24, f"sites/{T156}.json#acquisitions {timing}", 1),
        "nisar_bright": ref(web, f"{pair}/corridor_A|built_up/brighter_pct", 1),
        "nisar_bright_band": ref(web, f"{pair}/band_A|built_up/brighter_pct", 1),
    } | _rain2(web)


def _rain(web: Path) -> dict[str, Any]:
    half = at(web, f"{RAIN}#half_hourly_mm")
    day = at(web, "event.json#date")
    peak = max((t for t in half if t.startswith(day)), key=lambda t: half[t]["A"])
    start = dt.datetime.fromisoformat(peak.replace("Z", "+00:00"))
    local = (start + dt.timedelta(hours=LOCAL_OFFSET_H)).strftime("%H:%M")
    return {
        "peak_local": val(
            local,
            f"{RAIN}#half_hourly_mm (half hour with most rain over A on {day})"
            f" + {LOCAL_OFFSET_H} h",
        ),
        "peak_mm": ref(web, f"{RAIN}#half_hourly_mm/{peak}/A", 1),
        "peak_cell": ref(web, f"{RAIN}#half_hourly_mm/{peak}/max_cell", 1),
        "area_a": ref(web, "analysis/terrain.json#sais/A/area_km2", 0),
        "cell_w": ref(web, f"{RAIN}#cell_km/east_west", 1),
        "cell_h": ref(web, f"{RAIN}#cell_km/north_south", 0),
        "rain30": ref(web, f"{RAIN}#accumulation_mm/A/30d", 0),
    } | _rain2(web)


RAIN2_MIN_MM = 0.1  # half-hours of the second rain: at least this much over catchment A


def _rain2(web: Path) -> dict[str, Any]:
    """The second rain, on the local day after the event: its hours (half-hours with at least
    RAIN2_MIN_MM over A), total, peak, how long before the NISAR 092D image it ended, and the
    rain from its end to the Sentinel-2 image of 16.07."""
    half = at(web, f"{RAIN}#half_hourly_mm")
    local = dt.timedelta(hours=LOCAL_OFFSET_H)
    day = dt.date.fromisoformat(at(web, "event.json#date")) + dt.timedelta(days=1)

    def t(k: str) -> dt.datetime:
        return dt.datetime.fromisoformat(k.replace("Z", "+00:00"))

    keys = sorted(k for k in half if (t(k) + local).date() == day)
    wet = [k for k in keys if half[k]["A"] >= RAIN2_MIN_MM]
    if not wet:
        raise ValueError(f"no rain over A on {day} (local)")
    first, last = wet[0], wet[-1]
    burst = [k for k in keys if first <= k <= last]
    peak = max(burst, key=lambda k: half[k]["A"])
    end = t(last) + dt.timedelta(minutes=30)
    nisar = _start(first_after(web, T092))
    s2 = dt.datetime.fromisoformat(
        at(web, "analysis/s2-change.json#pairs/event/to") + "T00:00:00+00:00"
    )
    s2_time = dt.datetime.fromisoformat(
        at(web, f"analysis/s2-change.json#scenes/{s2.date().isoformat()}/datetime").replace(
            "Z", "+00:00"
        )
    )
    src = f"{RAIN}#half_hourly_mm/*/A, half-hours of {day} (local) with ≥ {RAIN2_MIN_MM} mm"
    return {
        "rain2_from": val(
            (t(first) + local).strftime("%H:%M"), f"{src}: start of the first + {LOCAL_OFFSET_H} h"
        ),
        "rain2_to": val(
            (end + local).strftime("%H:%M"), f"{src}: end of the last + {LOCAL_OFFSET_H} h"
        ),
        "rain2_mm": val(
            sum(half[k]["A"] for k in burst), f"{src}: sum from the first to the last", 1
        ),
        "rain2_peak_local": val(
            (t(peak) + local).strftime("%H:%M"), f"{src}: the wettest + {LOCAL_OFFSET_H} h"
        ),
        "rain2_gap": val(
            (nisar - end).total_seconds() / 3600,
            f"sites/{T092}.json#acquisitions (first after the event) − end of the second rain",
            0,
        ),
        "dry_mm": val(
            sum(v["A"] for k, v in half.items() if end <= t(k) < s2_time),
            f"{RAIN}#half_hourly_mm/*/A from the end of the second rain to "
            "analysis/s2-change.json#scenes (16.07) datetime",
            1,
        ),
    }


def _rain14(web: Path) -> dict[str, Any]:
    """Could the second rain have made the signal? Values for the answer in the notes."""

    def coh(pair: str, cell: str) -> dict[str, Any]:
        return ref(web, f"{SZ}#coherence/{T156}/{pair}/{KA}|{cell}/mean", 2)

    return (
        _sai_a(web)
        | _rain2(web)
        | _kurulush(web)
        | {
            "band156_before": coh("2026-06-25_2026-07-07", "band_A"),
            "band156_event": coh("2026-07-07_2026-07-19", "band_A"),
        }
    )


def _kurulush(web: Path) -> dict[str, Any]:
    base = f"{FP}#kurulush_coherence"
    return {
        "k092": ref(web, f"{base}/{T092}/observed", 2, scale=-1),
        "k156": ref(web, f"{base}/{T156}/observed", 2, scale=-1),
        "kp092": ref(web, f"{base}/{T092}/share_at_least_as_extreme", 0, scale=100),
        "kp156": ref(web, f"{base}/{T156}/share_at_least_as_extreme", 0, scale=100),
    }


def _unseen(web: Path) -> dict[str, Any]:
    s2 = "analysis/s2-change.json#pairs"
    boston = "Бостон|corridor_C"
    return {
        "b_s2_event": ref(web, f"{SZ}#s2/event/{boston}/brightened_pct", 1),
        "b_s2_control": ref(web, f"{SZ}#s2/control/{boston}/brightened_pct", 1),
        "b_coh_before": ref(web, f"{SZ}#coherence/{T092}/2026-06-20_2026-07-02/{boston}/mean", 2),
        "b_coh_event": ref(web, f"{SZ}#coherence/{T092}/2026-07-02_2026-07-14/{boston}/mean", 2),
        "d_s2_event": ref(web, f"{s2}/event/cells/corridor_D|built_up/brightened_pct", 1),
        "d_s2_control": ref(web, f"{s2}/control/cells/corridor_D|built_up/brightened_pct", 1),
    }


def _road(web: Path) -> dict[str, Any]:
    base = f"{FP}#main_road_s2"
    return {
        "road_event": ref(web, f"{base}/event_brightened_pct", 1),
        "road_control": ref(web, f"{base}/control_brightened_pct", 1),
        "road_p": ref(web, f"{base}/share_at_least_as_extreme", 0, scale=100),
    }


def _thresholds(web: Path) -> dict[str, Any]:
    cfg = "analysis/config.json"
    return {
        "thr_bright": ref(web, f"{cfg}#optical/brightening_threshold", 2),
        "thr_db": ref(web, f"{cfg}#radar/change_threshold_db", 0),
        "coh_low": ref(web, f"{cfg}#radar/coherence_low", 1),
        "buf": ref(web, f"{cfg}#terrain/corridor_buffer_m", 0),
        "band_near": ref(web, f"{cfg}#terrain/band_near_m", 0),
        "band_far": ref(web, f"{cfg}#terrain/band_far_m", 0),
    }


def _nisar(web: Path) -> dict[str, Any]:
    granule = first_after(web, T092)
    crid = re.search(r"_(P\d{5})_", granule)
    if crid is None:
        raise ValueError(f"no CRID in {granule}")
    return {
        "crid": val(crid.group(1), f"sites/{T092}.json#acquisitions (granule name)"),
        "shift": ref(web, f"{NZ}#stacks/{T092}/pairs/2026-07-02_2026-07-14/HH/scene_shift_db", 1),
    }


def _ground(web: Path) -> dict[str, Any]:
    reports = at(web, "event.json#reports")
    i = next(n for n, r in enumerate(reports) if r["public"] and r["figures"])
    j = next(n for n, f in enumerate(reports[i]["figures"]) if f["key"] == "yards_flooded")
    return {
        "bld_a": ref(web, "analysis/exposure-zones.json#zones/corridor_A/buildings", 0),
        "yards": ref(web, f"event.json#reports/{i}/figures/{j}/value", 0),
    }


def _numbers(web: Path) -> dict[str, Any]:
    reports = at(web, "event.json#reports")
    i = next(n for n, r in enumerate(reports) if r["public"] and r["figures"])
    keys = [f["key"] for f in reports[i]["figures"]]
    base = f"event.json#reports/{i}/figures"
    return {
        "yards": ref(web, f"{base}/{keys.index('yards_flooded')}/value", 0),
        "inside": ref(web, f"{base}/{keys.index('houses_water_inside')}/value", 0),
    }


# group → finding id → builder of its values (texts: data/content/findings-text.json)
GROUPS = {
    "findings": {
        "sai_a": _sai_a,
        "unseen": _unseen,
        "kurulush": _kurulush,
        "window": _window,
        "rain": _rain,
    },
    "questions": {"q_road": _road, "q_kurulush": _kurulush, "q_boston": _unseen},
    "limits": {"l_thresholds": _thresholds, "l_nisar": _nisar, "l_ground": _ground},
    "answers": {
        "a_boston": _unseen,
        "a_consistency": _sai_a,
        "a_imerg": _rain,
        "a_window": _window,
        "a_rain14": _rain14,
        "a_numbers": _numbers,
    },
}


def build(web: Path, texts: dict[str, dict[str, str]]) -> dict[str, Any]:
    out: dict[str, Any] = {"generated_from": "data/web/ (pipeline.findings)"}
    for group, builders in GROUPS.items():
        items = []
        for fid, builder in builders.items():
            values = builder(web)
            used: set[str] = set()
            for lang in ("ru", "en"):
                names = set(re.findall(r"\{(\w+)\}", texts[fid][lang]))
                if missing := names - set(values):
                    raise ValueError(
                        f"{fid}/{lang}: placeholders without a value: {sorted(missing)}"
                    )
                used |= names
            # keep only the values the texts show, so every published number is on the page
            items.append({"id": fid, **texts[fid], "values": {k: values[k] for k in sorted(used)}})
        out[group] = items
    return out


def main() -> None:
    configure_logging()
    result = build(WEB_DIR, json.loads(TEXT_FILE.read_text()))
    out = WEB_DIR / "analysis" / "findings.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    log.info("Wrote %s", out)


if __name__ == "__main__":
    main()
