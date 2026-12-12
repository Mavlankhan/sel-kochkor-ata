"""Before any deploy: the built site (web/dist/) must hold nothing from data/private/.

    npm --prefix web run build && python3 scripts/check_dist_private.py

Checks:
1. no file in dist/ comes from data/private/ (by name or identical bytes);
2. dist/data/event.json has public reports only and no figure equal to an unpublished one;
3. no text from the unpublished reports (source name, letter number, notes, labels) appears
   anywhere in dist/;
4. the unpublished numbers ≥ MIN_DISTINCT and their sums do not appear as JSON numbers in
   dist/data/ — the JS bundle is skipped here because library code holds unrelated integers
   (colour tables, error codes); 3. already covers the bundle's text.
"""

import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = Path(os.environ.get("DIST_DIR", ROOT / "web" / "dist"))
PRIVATE = ROOT / "data" / "private"
MIN_DISTINCT = 30


def numbers_in_json(x: object) -> list[float]:
    if isinstance(x, bool):
        return []
    if isinstance(x, (int, float)):
        return [float(x)]
    if isinstance(x, dict):
        return [n for v in x.values() for n in numbers_in_json(v)]
    if isinstance(x, list):
        return [n for v in x for n in numbers_in_json(v)]
    return []


def main() -> int:
    if not DIST.is_dir():
        print("web/dist/ missing: run npm --prefix web run build first")
        return 2
    problems: list[str] = []
    files = [p for p in DIST.rglob("*") if p.is_file()]
    private_files = [p for p in PRIVATE.rglob("*") if p.is_file()] if PRIVATE.is_dir() else []

    # 1. files
    digests = {hashlib.sha256(p.read_bytes()).hexdigest(): p for p in private_files}
    for f in files:
        if "private" in f.relative_to(DIST).as_posix():
            problems.append(f"path mentions private: {f}")
        if hashlib.sha256(f.read_bytes()).hexdigest() in digests:
            problems.append(f"same bytes as {digests[hashlib.sha256(f.read_bytes()).hexdigest()]}: {f}")

    priv = json.loads((PRIVATE / "event-private.json").read_text()) if (PRIVATE / "event-private.json").is_file() else {"reports": []}
    reports = priv["reports"]
    values = {f["value"] for r in reports for f in r["figures"]}
    sums: dict[str, float] = {}
    for r in reports:
        for f in r["figures"]:
            sums[f["key"]] = sums.get(f["key"], 0) + f["value"]
    values |= set(sums.values())
    # small numbers (3 basements, 25 houses) are everywhere in unrelated data (±3 dB, 25 h);
    # they are covered by the text check above, so only distinctive ones are checked as values
    values = {v for v in values if v >= MIN_DISTINCT}

    # 2. event.json
    event = json.loads((DIST / "data" / "event.json").read_text())
    for r in event["reports"]:
        if not r["public"] and r["figures"]:
            problems.append(f"event.json: unpublished report with figures: {r['id']}")
    # 3. texts
    texts = set()
    for r in reports:
        texts.add(r["source"]["name"])
        texts.update(re.findall(r"\d{2}-\d/\d{4,}", r["source"]["name"]))
        for lang in ("ru", "en"):
            if r.get("note"):
                texts.add(r["note"][lang])
            for f in r["figures"]:
                texts.add(f"{f['label'][lang]} ({f['scope'][lang]})")
    for f in files:
        if f.suffix not in (".js", ".json", ".html", ".css", ".geojson"):
            continue
        body = f.read_text(errors="ignore")
        for t in texts:
            if len(t) >= 6 and t in body:
                problems.append(f"unpublished text {t[:40]!r} in {f}")
    # 4. numbers in data files
    for f in (DIST / "data").rglob("*.json"):
        found = values & set(numbers_in_json(json.loads(f.read_text())))
        if found:
            problems.append(f"unpublished number(s) {sorted(found)} appear as values in {f.relative_to(DIST)}")

    print(f"scanned {len(files)} files in dist/ against {len(private_files)} private files, "
          f"{len(values)} unpublished numbers and {len(texts)} unpublished texts")
    for p in problems:
        print("PROBLEM:", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
