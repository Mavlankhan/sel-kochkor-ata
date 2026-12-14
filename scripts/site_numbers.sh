#!/usr/bin/env bash
# Renders the running site (default http://127.0.0.1:5180/) in RU and EN with Playwright CLI,
# reads the landing, every tab of the analysis screen and #/how, dumps the visible text (no chart axes),
# and checks every number against data/web/.
#   scripts/site_numbers.sh [base-url]
set -euo pipefail
BASE="${1:-http://127.0.0.1:5180/}"
CONFIG="${PLAYWRIGHT_CONFIG:-/home/mavlan/SARs /.playwright/cli.config.json}"
OUT="$(mktemp -d)"
cd "$(dirname "$0")/.."
for L in ru en; do
  q=$([ "$L" = en ] && echo "?lang=en" || echo "")
  playwright-cli --config="$CONFIG" open "${BASE}${q}" >/dev/null 2>&1
  playwright-cli resize 1440 900 >/dev/null 2>&1
  playwright-cli eval "() => new Promise(r => setTimeout(r, 2500))" >/dev/null 2>&1
  # the landing, then the analysis screen with each of its tabs; visible text only, without
  # charts, map credits or controls
  playwright-cli eval "async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const strip = () => document.querySelectorAll('svg, .maplibregl-ctrl-attrib, .maplibregl-ctrl-scale').forEach(e => e.style.display = 'none'); strip(); let text = document.body.innerText; location.hash = '#/analysis'; await wait(4000); for (const b of [...document.querySelectorAll('.an-tabs button')]) { b.click(); await wait(700); strip(); text += '\\n' + document.querySelector('.an-app').innerText } location.hash = '#/how'; await wait(2500); strip(); text += '\\n' + document.body.innerText; return text }" 2>&1 \
    | python3 -c 'import sys, json; raw = sys.stdin.read(); print(json.loads(raw[raw.find(chr(34)):raw.rfind(chr(34)) + 1]))' > "$OUT/page-$L.txt"
  playwright-cli close >/dev/null 2>&1
done
rm -rf .playwright-cli
python3 scripts/check_site_numbers.py "$OUT/page-ru.txt" "$OUT/page-en.txt"
