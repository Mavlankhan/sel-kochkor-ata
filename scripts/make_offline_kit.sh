#!/usr/bin/env bash
# Builds an offline kit for showing the project on a laptop without internet:
#   offline-kit/
#     site/            the website (relative paths, opens from any folder via a local server)
#     materials/       public report (PDF RU/EN), speaker notes (PDF), slides (PNG RU/EN)
#     start.sh         Linux/macOS: starts a local server and opens the browser
#     start.bat        Windows: the same (needs Python 3); otherwise use materials/
#     README.txt
#   offline-kit.zip
# Nothing from data/private/ goes in (checked by scripts/check_dist_private.py).
set -euo pipefail
cd "$(dirname "$0")/.."
KIT=offline-kit
rm -rf "$KIT" "$KIT.zip"
(cd web && npx vite build --base=./ --outDir ../"$KIT"/site --emptyOutDir >/dev/null)
DIST_DIR="$KIT/site" python3 scripts/check_dist_private.py
mkdir -p "$KIT/materials"
cp -r docs/materials/report-ru.pdf docs/materials/report-en.pdf docs/materials/notes-ru.pdf docs/materials/slides "$KIT/materials/"
cat > "$KIT/start.sh" <<'SH'
#!/usr/bin/env bash
# Shows the site without internet: a local server on port 8765, then the browser.
cd "$(dirname "$0")/site"
URL="http://127.0.0.1:8765/"
python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
(xdg-open "$URL" || open "$URL") >/dev/null 2>&1 || echo "Open $URL in a browser"
echo "Site: $URL  (English: ${URL}?lang=en). Press Ctrl+C to stop."
wait $SERVER
SH
cat > "$KIT/start.bat" <<'BAT'
@echo off
rem Shows the site without internet (needs Python 3). If Python is missing,
rem open the PDF and PNG files in the "materials" folder instead.
cd /d "%~dp0site"
where python >nul 2>nul || (echo Python 3 not found. Open the files in the "materials" folder. & pause & exit /b 1)
start "" http://127.0.0.1:8765/
python -m http.server 8765 --bind 127.0.0.1
BAT
cat > "$KIT/README.txt" <<'TXT'
Что видел спутник / What the Satellite Saw — офлайн-комплект

1. Без интернета и без программ: папка materials/
   - report-ru.pdf, report-en.pdf — отчёт A4 (публичная версия)
   - notes-ru.pdf — шпаргалка докладчика
   - slides/ru, slides/en — слайды 1920x1080 (PNG), по порядку 01…06

2. Сайт без интернета (нужен Python 3):
   - Linux/macOS: ./start.sh
   - Windows: двойной щелчок по start.bat
   Откроется http://127.0.0.1:8765/ (английская версия: ?lang=en).
   Сайт не открывается двойным щелчком по index.html: браузер не даёт читать файлы данных.

Служебная версия отчёта (с оперативной информацией МЧС) в комплект НЕ входит.
TXT
chmod +x "$KIT/start.sh"
(cd "$KIT" && zip -qr "../$KIT.zip" .)
du -sh "$KIT" "$KIT.zip"
