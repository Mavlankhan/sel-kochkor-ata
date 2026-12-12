# Что видел спутник · What the Satellite Saw

Что спутники могут сказать о селе 13 июля 2026 года в Кочкор-Ате и соседних сёлах
(Ноокенский район, Джалал-Абадская область): что было до, сколько выпало осадков, где прошёл
поток, кто оказался на пути, и что спутники увидели, а что нет.

What satellites can tell about the mudflow of 13 July 2026 in Kochkor-Ata and nearby villages
(Nooken district, Jalal-Abad region, Kyrgyzstan): the ground before, the rain, where the flow
went, who was in its way, and what the satellites did and did not see.

Подготовлено к конференции МЧС КР при поддержке ОБСЕ «Региональное сотрудничество в области
мониторинга, прогнозирования и снижения риска ЧС в условиях изменения климата», 17–18 декабря
2026, Бишкек. Студенческий проект (КГТУ им. И. Раззакова). Не официальный продукт МЧС КР или
другого ведомства.

Бэкенд основан на TRACE / Data Nebula (github.com/nellyiishh/Data-Nebula-), авторы: команда
Data Nebula, используется с разрешения команды.

## Status

Stages 1–5 done locally: data, pipeline, website (RU/EN), printable report, slides, speaker
notes, offline kit. Not deployed yet (see "Deploy" below).

## Layout

```
data/event.json        hand-written: the event, its reports (public and not), the stacks
data/manifest.json     NISAR stacks for pipeline.prepare_nisar (pipeline.make_manifest)
data/cache/            cached search answers (ASF, CMR, STAC, OSM Overpass, MChS page)
data/raw/, derived/    gitignored: downloads and prepared stacks
data/web/              website data written by pipeline.export_static (committed)
backend/               FastAPI (read-only) + offline pipeline
contracts/openapi.json generated from the backend
scripts/stage1/        exploratory search and terrain scripts from stage 1
docs/figures/          stage-1 figures
```

One event, several image stacks: each stack (one NISAR track, one Sentinel-1 track, Sentinel-2,
…) is a pipeline "site" with the same study area. `data/web/event.json` lists them; the website
is built from the event, and stack ids stay internal.

## Run

```bash
cd backend
uv sync --group pipeline
uv run --group pipeline pytest
uv run ruff check . && uv run pyright
uv run python -m app.export_openapi        # after any API change
uv run uvicorn app.main:app --reload       # http://localhost:8000/docs
```

Settings and the Earthdata token live in `.env` at the repo root (gitignored; see
`.env.example`). Never commit or print the token.

`pysheds` needs `numpy<2.4` (it still calls `np.in1d`); the pin is in `backend/pyproject.toml`.

## Materials for the conference

Rendered from the running dev servers (`scripts/render_materials.sh`):

| File | What |
|---|---|
| `docs/materials/report-ru.pdf`, `report-en.pdf` | A4 report, 2 pages, public (only `public: true` sources) |
| `docs/materials/notes-ru.pdf` | speaker notes: three points, what not to say, answers to hard questions |
| `docs/materials/slides/{ru,en}/0N-*.png` | six 1920×1080 slides, each with image dates and sources |
| `data/private/materials/report-dsp-ru.pdf`, `notes-dsp-ru.pdf` | **local only, gitignored**: «Для служебного пользования МЧС КР», with the unpublished MChS numbers |

```bash
cd web && npx vite --port 5180                      # public dev server
cd web && SEL_PRIVATE=1 npx vite --port 5181        # serves data/private/ (local only)
scripts/render_materials.sh                         # PDFs and PNGs from both servers
```

Pages of the site in print mode: `?view=report`, `?view=notes`, `?view=slide&n=title|s2|coherence|rain|matrix|unseen`
(add `&lang=en`; add `&private=1` on the SEL_PRIVATE server for the official-use versions).

## Show it without internet

```bash
scripts/make_offline_kit.sh      # → offline-kit/ and offline-kit.zip
```

On the presentation laptop unzip `offline-kit.zip`, then `./start.sh` (Linux/macOS) or
`start.bat` (Windows, needs Python 3). The site opens at http://127.0.0.1:8765/ and makes no
external requests (checked). Without Python, use `materials/` (PDF and PNG). The official-use
report is not in the kit.

## Checks before a commit or deploy

```bash
cd backend && uv run --group pipeline pytest && uv run ruff check . && uv run pyright
cd web && npx tsc -b && npx oxlint && npm run build
scripts/site_numbers.sh                 # every number on the RU/EN page is in data/web/
python3 scripts/check_dist_private.py   # nothing from data/private/ in web/dist/
```

## Deploy (prepared, not run)

`.github/workflows/pages.yml` builds `web/` with the committed `data/web/` on every push to
`master`, runs `check_dist_private.py`, and publishes `web/dist/` to GitHub Pages.

1. Create the repository `mavlankhan/sel-kochkor-ata` on GitHub (public or private with Pages).
2. Settings → Pages → Source: **GitHub Actions**.
3. Locally: `git remote add origin git@github.com:mavlankhan/sel-kochkor-ata.git`, then
   `git push -u origin master` (on command only).
4. The site appears at `https://mavlankhan.github.io/sel-kochkor-ata/` after the workflow
   (~2 min). `?view=report&private=1` there shows an error, by design: no private data online.

## Sources and licences

NISAR (NASA/ISRO, ASF DAAC), Sentinel-1 via OPERA RTC-S1 (NASA JPL, ASF), Sentinel-2 L2A
(ESA Copernicus, Earth Search by Element 84), GPM IMERG (NASA GES DISC), ESA WorldCover 2021,
Copernicus DEM GLO-30 (© DLR/Airbus, ESA), OpenStreetMap (© OpenStreetMap contributors, ODbL).
Event numbers: MChS of Kyrgyzstan via Economist.kg (public) and an unpublished MChS message,
always labelled as such on the site.
