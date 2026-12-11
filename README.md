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

Stage 2 (skeleton): the backend and pipeline are copied and renamed for this event, tests pass,
nothing is processed yet. `data/web/` does not exist until the pipeline runs (stage 3).

## Layout

```
data/event.json        hand-written: the event, its reports (public and not), the stacks
data/manifest.json     NISAR stacks for pipeline.prepare_nisar (scripts/make_manifest.py)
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

## Sources and licences

NISAR (NASA/ISRO, ASF DAAC), Sentinel-1 via OPERA RTC-S1 (NASA JPL, ASF), Sentinel-2 L2A
(ESA Copernicus, Earth Search by Element 84), NASA HLS, GPM IMERG (NASA GES DISC),
Copernicus DEM GLO-30 (© DLR/Airbus, ESA), OpenStreetMap (© OpenStreetMap contributors, ODbL).
Event numbers: MChS of Kyrgyzstan via Economist.kg (public) and an unpublished MChS message,
always labelled as such on the site.
