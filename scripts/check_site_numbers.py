"""Every number shown on the website must be a number in data/web/.

    python3 scripts/check_site_numbers.py page-ru.txt page-en.txt   # "-en" in the name = English

The text files are the visible text of the rendered page (no chart axes), dumped by
Playwright for each language. A page number "matches" when some value in data/web/ (a JSON
number, or a number inside a JSON string) gives it after rounding to the shown decimals, also
allowing x100 (shares shown as %) and a sign change (drops shown as positive). Dates, clock
times and identifiers such as "Sentinel-2", "092D" or "ЭМ-04" are skipped.

Exit code 1 and a list of unmatched numbers if anything is not found.
"""

import json
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data" / "web"
SKIP_SUFFIXES = (".geojson",)

# thousands separators: no-break space, narrow no-break space, plain space
SPACES = "[" + chr(0x00A0) + chr(0x202F) + " ]"
# Russian: "1 183", "13,8"; English: "1,183", "13.8"
NUMBERS = {
    "ru": re.compile(
        r"(?<![\w.,\-])[−-]?\d{1,3}(?:" + SPACES + r"\d{3})+(?:,\d+)?(?!\w)"
        r"|(?<![\w.,\-])[−-]?\d+(?:,\d+)?(?![\w,])"
    ),
    "en": re.compile(
        r"(?<![\w.,\-])[−-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\w)"
        r"|(?<![\w.,\-])[−-]?\d+(?:\.\d+)?(?![\w.])"
    ),
}
MONTHS = (
    "января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|"
    "January|February|March|April|May|June|July|August|September|October|November|December"
)
DATE = re.compile(
    r"\b\d{1,2}\.\d{2}(?:\.\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b"
    r"|\b\d{1,2}\s+(?:" + MONTHS + r")(?:\s+\d{4})?\b"
)
IDENT = re.compile(r"[A-Za-zА-Яа-яЁё]+-\d+[A-Za-z]*|\b\d{3}\s?[AD]\b|\bL\d[A-Z]?\b|\bV\d+\b")


def data_values() -> set[float]:
    values: set[float] = set()

    def walk(x: object) -> None:
        if isinstance(x, bool):
            return
        if isinstance(x, (int, float)):
            values.add(float(x))
        elif isinstance(x, str):
            values.update(float(m.replace("−", "-")) for m in re.findall(r"[−-]?\d+(?:\.\d+)?", x))
        elif isinstance(x, dict):
            for k, v in x.items():
                walk(k)
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)

    for path in DATA.rglob("*.json"):
        if path.suffix not in SKIP_SUFFIXES:
            walk(json.loads(path.read_text()))
    return values


def page_numbers(text: str, lang: str) -> list[tuple[float, int, str]]:
    text = DATE.sub(" ", IDENT.sub(" ", text))
    out = []
    for m in NUMBERS[lang].finditer(text):
        raw = m.group(0).replace("−", "-")
        clean = re.sub(SPACES, "", raw).replace(",", ".") if lang == "ru" else raw.replace(",", "")
        decimals = len(clean.split(".")[1]) if "." in clean else 0
        context = text[max(0, m.start() - 40) : m.end() + 20].replace("\n", " ")
        out.append((float(clean), decimals, context))
    return out


def matches(value: float, decimals: int, data: set[float]) -> bool:
    half_step = 0.25 * 10 ** (-decimals)
    return any(
        abs(round(candidate, decimals) - value) < half_step
        for v in data
        for candidate in (v, -v, v * 100, -v * 100)
    )


def main(files: list[str]) -> int:
    data = data_values()
    missing = []
    checked = 0
    for f in files:
        lang = "en" if Path(f).stem.endswith("-en") else "ru"
        for value, decimals, context in page_numbers(Path(f).read_text(), lang):
            checked += 1
            if not matches(value, decimals, data):
                missing.append((f, value, context))
    print(f"checked {checked} numbers on the page against {len(data)} values in data/web/")
    for f, value, context in missing:
        print(f"NOT IN DATA: {value} ({Path(f).name}): …{context}…")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
