#!/usr/bin/env bash
# Renders the printable materials from the running dev servers with Playwright CLI:
#   public  (http://127.0.0.1:5180/): docs/materials/report-{ru,en}.pdf, notes-ru.pdf,
#                                     slides/{ru,en}/NN-<id>.png (1920x1080)
#   private (http://127.0.0.1:5181/, started with SEL_PRIVATE=1):
#                                     data/private/materials/report-dsp-ru.pdf, notes-dsp-ru.pdf
# The private outputs stay in data/private/ (gitignored) and are never built into the site.
set -euo pipefail
cd "$(dirname "$0")/.."
PUBLIC="${PUBLIC_URL:-http://127.0.0.1:5180/}"
PRIVATE="${PRIVATE_URL:-http://127.0.0.1:5181/}"
CONFIG="${PLAYWRIGHT_CONFIG:-/home/mavlan/SARs /.playwright/cli.config.json}"
OUT=docs/materials
PRIV=data/private/materials
mkdir -p "$OUT/slides/ru" "$OUT/slides/en" "$PRIV"
WORK="$(mktemp -d)"
cd "$WORK"

wait_ready() {  # fonts and images loaded
  playwright-cli eval "async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))); await new Promise(r => setTimeout(r, 800)) }" >/dev/null 2>&1
}
pdf() {  # url, output
  playwright-cli --config="$CONFIG" open "$1" >/dev/null 2>&1
  wait_ready
  playwright-cli pdf --filename="$2" >/dev/null 2>&1
  playwright-cli close >/dev/null 2>&1
}

pdf "${PUBLIC}?view=report" "$OLDPWD/$OUT/report-ru.pdf"
pdf "${PUBLIC}?view=report&lang=en" "$OLDPWD/$OUT/report-en.pdf"
pdf "${PUBLIC}?view=notes" "$OLDPWD/$OUT/notes-ru.pdf"
pdf "${PRIVATE}?view=report&private=1" "$OLDPWD/$PRIV/report-dsp-ru.pdf"
pdf "${PRIVATE}?view=notes&private=1" "$OLDPWD/$PRIV/notes-dsp-ru.pdf"

i=1
for id in title s2 coherence rain matrix unseen; do
  for L in ru en; do
    q=$([ "$L" = en ] && echo "&lang=en" || echo "")
    playwright-cli --config="$CONFIG" open "${PUBLIC}?view=slide&n=${id}${q}" >/dev/null 2>&1
    playwright-cli resize 1920 1080 >/dev/null 2>&1
    wait_ready
    playwright-cli screenshot --filename="$OLDPWD/$OUT/slides/$L/0${i}-${id}.png" >/dev/null 2>&1
    playwright-cli close >/dev/null 2>&1
  done
  i=$((i + 1))
done
cd "$OLDPWD" && rm -rf "$WORK"
ls -la "$OUT" "$OUT/slides/ru" "$PRIV"
