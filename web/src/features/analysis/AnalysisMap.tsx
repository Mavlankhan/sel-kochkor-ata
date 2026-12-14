import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, ImageSource, Map as MlMap, MapGeoJSONFeature, StyleSpecification } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Corners, S2Layers } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { formatNumber } from '../../core/i18n/format'
import { useLang, type Lang } from '../../core/i18n/lang'
import { webgl2Available } from '../../core/map/webgl'
import type { Terrain3d } from '../hero3d/types'
import type { ExposureJson, SettlementZonesJson, TerrainJson } from '../story/screens/analysisTypes'
import { AC } from './analysisCopy'
import { Swipe } from './Swipe'

maplibregl.setWorkerUrl(workerUrl)

interface Geometry { type: string; coordinates: unknown }
interface Feature { type: 'Feature'; properties: Record<string, unknown> | null; geometry: Geometry }
interface FeatureCollection { type: 'FeatureCollection'; features: Feature[] }

export type Track = 'kochkor-ata-nisar-092d' | 'kochkor-ata-nisar-156a'
export interface Chips {
  mask: boolean
  coherence: boolean
  channels: boolean
  corridors: boolean
  buildings: boolean
  terrain: boolean
  compare: boolean
  falses: boolean
}

export interface MapData {
  layers: S2Layers
  terrain3d: Terrain3d
  terrain: TerrainJson
  zones: SettlementZonesJson
  exposure: ExposureJson
  coherence: Record<Track, { file: string; corners: Corners; from: string; to: string }>
  falseObserved: Record<Track, number>
}

interface Props {
  data: MapData
  date: 'before' | 'after'
  chips: Chips
  track: Track
  falseShown: number // copies drawn so far (they appear one by one)
  arrive?: boolean // opened from the landing: fly in from high above
}

const TOWN = { center: [72.473, 41.043] as [number, number], zoom: 13.6, pitch: 58, bearing: 18 }
const EXAGGERATION = 1.35
const SIGNAL = '#ff7a3d'
const TEXT = '#f3f5f4'
const UNSEEN = '#a8b2bc'

function boundsOf(c: Corners): [[number, number], [number, number]] {
  const xs = c.map((p) => p[0])
  const ys = c.map((p) => p[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}

function centroid(geom: Geometry): [number, number] {
  const pts: number[][] = []
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') pts.push(c as number[])
    else if (Array.isArray(c)) c.forEach(walk)
  }
  walk(geom.coordinates)
  const xs = pts.map((p) => p[0]!)
  const ys = pts.map((p) => p[1]!)
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

/** The interactive map: Sentinel-2 before/after as the base, the analysis layers on top, popups
 * with numbers from data/web/. Two synced maps make the before/after divider. */
export function AnalysisMap({ data, date, chips, track, falseShown, arrive }: Props) {
  const lang = useLang()
  const topRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const top = useRef<MlMap | null>(null)
  const markers = useRef<maplibregl.Marker[]>([])
  const loaded = useRef<Set<string>>(new Set())
  const arrived = useRef(false)
  const [ready, setReady] = useState(false)
  const [split, setSplit] = useState(50)
  const [gl] = useState(() => webgl2Available())
  const ctx = useRef({ lang, data, track })
  ctx.current = { lang, data, track }

  const s2 = data.layers
  const [beforeDay, afterDay] = [s2.layers['brightened_built_up']?.from ?? '', s2.layers['brightened_built_up']?.to ?? '']
  const img = (d: string) => dataUrl(s2.layers[d]?.file ?? '')

  useEffect(() => {
    if (!gl || !topRef.current || !bottomRef.current) return
    const lazyLoaded = loaded.current
    const corners = s2.corners
    const base = (d: string): StyleSpecification => ({
      version: 8,
      sources: { rgb: { type: 'image', url: img(d), coordinates: corners } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1116' } },
        { id: 'rgb', type: 'raster', source: 'rgb', paint: { 'raster-fade-duration': 0 } },
      ],
    })
    const opts = { bounds: boundsOf(corners), fitBoundsOptions: { padding: 16 }, attributionControl: false as const, maxPitch: 70, fadeDuration: 0 }
    const tm = new maplibregl.Map({ ...opts, container: topRef.current, style: base(afterDay) })
    const bm = new maplibregl.Map({ ...opts, container: bottomRef.current, style: base(beforeDay), interactive: false })
    tm.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    tm.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right')
    tm.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: `Sentinel-2 L2A (ESA Copernicus) · NISAR (NASA/ISRO, ASF) · Copernicus DEM GLO-30 (© DLR/Airbus) · © OpenStreetMap (ODbL)` }), 'bottom-right')
    tm.on('move', () => bm.jumpTo({ center: tm.getCenter(), zoom: tm.getZoom(), bearing: tm.getBearing(), pitch: tm.getPitch() }))
    if (import.meta.env.DEV) (window as unknown as { __an?: MlMap }).__an = tm
    let n = 0
    const done = () => ++n === 2 && setReady(true)
    bm.on('load', done)
    tm.on('load', () => {
      tm.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      const t3 = data.terrain3d
      tm.addSource('dem', { type: 'raster-dem', tiles: [dataUrl(t3.tiles)], tileSize: 256, encoding: t3.encoding, minzoom: t3.minzoom, maxzoom: t3.maxzoom, bounds: t3.bounds })
      const gj = (id: string, file: string | FeatureCollection) => tm.addSource(id, { type: 'geojson', data: typeof file === 'string' ? dataUrl(file) : (file as unknown as string) })
      gj('bands', 'analysis/bands.geojson')
      gj('corridors', 'analysis/corridors.geojson')
      gj('basins', 'analysis/basins.geojson')
      gj('channels', 'analysis/channels.geojson')
      gj('settlements', 'analysis/settlements.geojson')
      const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
      gj('buildings', empty) // filled on first use (large)
      gj('falses', empty) // filled on first use (large)
      tm.addSource('mask', { type: 'image', url: dataUrl(s2.layers['brightened_built_up']?.file ?? ''), coordinates: corners })
      const coh = data.coherence[ctx.current.track]
      tm.addSource('coherence', { type: 'image', url: dataUrl(coh.file), coordinates: coh.corners })
      const hidden = { visibility: 'none' as const }
      tm.addLayer({ id: 'bands-fill', type: 'fill', source: 'bands', layout: hidden, paint: { 'fill-color': UNSEEN, 'fill-opacity': 0.18 } })
      tm.addLayer({ id: 'bands-line', type: 'line', source: 'bands', layout: hidden, paint: { 'line-color': UNSEEN, 'line-width': 1, 'line-dasharray': [2, 2] } })
      tm.addLayer({ id: 'corridors-fill', type: 'fill', source: 'corridors', layout: hidden, paint: { 'fill-color': TEXT, 'fill-opacity': 0.12 } })
      tm.addLayer({ id: 'corridors-line', type: 'line', source: 'corridors', layout: hidden, paint: { 'line-color': TEXT, 'line-width': 1.5 } })
      tm.addLayer({ id: 'basins-line', type: 'line', source: 'basins', layout: hidden, paint: { 'line-color': '#8fc9ff', 'line-width': 1.5, 'line-opacity': 0.8 } })
      tm.addLayer({ id: 'basins-fill', type: 'fill', source: 'basins', layout: hidden, paint: { 'fill-color': '#8fc9ff', 'fill-opacity': 0.02 } })
      tm.addLayer({ id: 'channels', type: 'line', source: 'channels', layout: hidden, paint: { 'line-color': '#8fc9ff', 'line-width': 2.5 } })
      tm.addLayer({ id: 'buildings', type: 'fill', source: 'buildings', layout: hidden, paint: { 'fill-color': '#f3f5f4', 'fill-opacity': 0.35, 'fill-outline-color': '#f3f5f4' } })
      tm.addLayer({ id: 'coherence', type: 'raster', source: 'coherence', layout: hidden, paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 } })
      tm.addLayer({ id: 'mask', type: 'raster', source: 'mask', paint: { 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } })
      // copies: thin outlines only (a hundred fills would turn into one grey mass); the fill is
      // invisible and only catches clicks
      const real = ['==', ['get', 'kind'], 'real'] as maplibregl.ExpressionSpecification
      const low = ['==', ['get', 'as_low'], true] as maplibregl.ExpressionSpecification
      tm.addLayer({ id: 'falses-fill', type: 'fill', source: 'falses', layout: hidden, paint: { 'fill-color': TEXT, 'fill-opacity': ['case', real, 0.22, 0] } })
      tm.addLayer({ id: 'falses-line', type: 'line', source: 'falses', layout: hidden, paint: {
        'line-color': ['case', real, TEXT, low, SIGNAL, UNSEEN],
        'line-width': ['case', real, 3.5, low, 2.5, 0.8],
        'line-opacity': ['case', real, 1, low, 1, 0.5],
      } })
      tm.addLayer({ id: 'settlements', type: 'line', source: 'settlements', paint: { 'line-color': TEXT, 'line-width': 1.2, 'line-opacity': 0.75, 'line-dasharray': [3, 2] } })
      tm.addLayer({ id: 'settlements-hit', type: 'fill', source: 'settlements', paint: { 'fill-color': TEXT, 'fill-opacity': 0 } })

      const popup = (lngLat: maplibregl.LngLat, html: string) =>
        new maplibregl.Popup({ closeButton: true, className: 'an-popup', maxWidth: '340px' }).setLngLat(lngLat).setHTML(html).addTo(tm)
      const order = ['falses-fill', 'corridors-fill', 'bands-fill', 'settlements-hit', 'basins-fill']
      tm.on('click', (e) => {
        const layers = order.filter((id) => tm.getLayer(id) && tm.getLayoutProperty(id, 'visibility') !== 'none')
        const hits = tm.queryRenderedFeatures(e.point, { layers })
        // the most specific thing under the cursor wins (a corridor before its catchment)
        const f = hits.sort((a, b) => order.indexOf(a.layer.id) - order.indexOf(b.layer.id))[0]
        if (f) popup(e.lngLat, describe(f, ctx.current))
      })
      for (const id of order) {
        tm.on('mouseenter', id, () => (tm.getCanvas().style.cursor = 'pointer'))
        tm.on('mouseleave', id, () => (tm.getCanvas().style.cursor = ''))
      }
      done()
    })
    const ro = new ResizeObserver(() => {
      tm.resize()
      bm.resize()
    })
    if (wrapRef.current) ro.observe(wrapRef.current)
    top.current = tm
    return () => {
      ro.disconnect()
      tm.remove()
      bm.remove()
      top.current = null
      lazyLoaded.clear()
      setReady(false)
    }
    // built once; the effects below follow the controls
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])

  // village labels as HTML markers (no glyph server: the site works offline)
  useEffect(() => {
    const tm = top.current
    if (!tm || !ready) return
    let alive = true
    fetch(dataUrl('analysis/settlements.geojson'))
      .then((r) => r.json() as Promise<FeatureCollection>)
      .then((fc) => {
        if (!alive) return
        markers.current.forEach((m) => m.remove())
        markers.current = fc.features.map((f) => {
          const el = document.createElement('div')
          el.className = 'an-label'
          const name = String(f.properties?.['name'] ?? '')
          el.textContent = AC.villages[name]?.[lang] ?? name
          return new maplibregl.Marker({ element: el }).setLngLat(centroid(f.geometry)).addTo(tm)
        })
      })
    return () => {
      alive = false
    }
  }, [ready, lang])

  // base image, layers on/off
  useEffect(() => {
    const tm = top.current
    if (!tm || !ready) return
    ;(tm.getSource('rgb') as ImageSource).updateImage({ url: img(date === 'before' ? beforeDay : afterDay) })
    const vis = (id: string, on: boolean) => tm.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    vis('mask', chips.mask)
    vis('coherence', chips.coherence)
    for (const id of ['channels', 'basins-line', 'basins-fill']) vis(id, chips.channels)
    for (const id of ['corridors-fill', 'corridors-line', 'bands-fill', 'bands-line']) vis(id, chips.corridors)
    vis('buildings', chips.buildings)
    for (const id of ['falses-line', 'falses-fill']) vis(id, chips.falses)
    const lazy = (key: string, source: string, file: string) => {
      if (loaded.current.has(key)) return
      loaded.current.add(key)
      ;(tm.getSource(source) as GeoJSONSource).setData(dataUrl(file))
    }
    if (chips.buildings) lazy('buildings', 'buildings', 'analysis/buildings.geojson')
    if (chips.falses) lazy('falses', 'falses', 'analysis/false-corridors.geojson')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, date, chips])

  // coherence track and the copies of the same track
  useEffect(() => {
    const tm = top.current
    if (!tm || !ready) return
    const c = data.coherence[track]
    ;(tm.getSource('coherence') as ImageSource).updateImage({ url: dataUrl(c.file), coordinates: c.corners })
    const f: maplibregl.FilterSpecification = ['any', ['==', ['get', 'kind'], 'real'], ['all', ['==', ['get', 'stack'], track], ['<=', ['get', 'n'], falseShown]]]
    tm.setFilter('falses-line', f)
    tm.setFilter('falses-fill', f)
  }, [ready, track, falseShown, data.coherence])

  // 3D terrain: tilt towards Kochkor-Ata (camera "B"), or back to the flat overview
  useEffect(() => {
    const tm = top.current
    if (!tm || !ready) return
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (chips.terrain) {
      tm.setTerrain({ source: 'dem', exaggeration: EXAGGERATION })
      if (arrive && !arrived.current && !calm) {
        arrived.current = true
        tm.jumpTo({ center: TOWN.center, zoom: TOWN.zoom - 1.4, pitch: 20, bearing: TOWN.bearing - 14 })
        tm.easeTo({ ...TOWN, duration: 2600 })
      } else tm.easeTo({ ...TOWN, duration: calm ? 0 : 1800 })
    } else {
      tm.setTerrain(null)
      if (tm.getPitch() > 0) tm.easeTo({ pitch: 0, bearing: 0, duration: calm ? 0 : 900 })
    }
  }, [ready, chips.terrain, arrive])

  const showSwipe = chips.compare && !chips.terrain
  return (
    <div className="an-map" ref={wrapRef}>
      {gl ? (
        <>
          <div ref={bottomRef} className="an-canvas an-canvas--bottom" aria-hidden={!showSwipe} />
          <div ref={topRef} className="an-canvas an-canvas--top" style={showSwipe ? { clipPath: `inset(0 0 0 ${split}%)` } : undefined} />
          {showSwipe && (
            <Swipe split={split} setSplit={setSplit} wrap={wrapRef} label={AC.swipe[lang]} before={`${AC.before[lang]} · ${dm(beforeDay)}`} after={`${AC.after[lang]} · ${dm(date === 'before' ? beforeDay : afterDay)}`} />
          )}
          {chips.terrain && ready && <div className="an-badge">{AC.terrainNote[lang]} ×{formatNumber(EXAGGERATION, 2, lang)}</div>}
          {!ready && <div className="an-loading">{AC.loading[lang]}</div>}
        </>
      ) : (
        <figure className="an-still">
          <img src={img(date === 'before' ? beforeDay : afterDay)} alt="" />
          <figcaption>{AC.noGl[lang]}</figcaption>
        </figure>
      )}
    </div>
  )
}

const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Popup text for a clicked feature; every number from data/web/. */
function describe(f: MapGeoJSONFeature, c: { lang: Lang; data: MapData; track: Track }): string {
  const { lang, data } = c
  const n = (v: number | null | undefined, d: number) => (v == null ? '—' : formatNumber(v, d, lang))
  const p = f.properties as Record<string, unknown>
  const pct = (v: number | null | undefined) => `${n(v, 1)}&nbsp;%`
  const tracks: Track[] = ['kochkor-ata-nisar-092d', 'kochkor-ata-nisar-156a']
  const zoneRows = (zone: string) => {
    const villages = Object.keys(AC.villages).filter((v) => (data.zones.s2.event[`${v}|${zone}`]?.pixels ?? 0) > 0)
    const s2 = villages.map((v) => `<tr><th>${esc(AC.villages[v]![lang])}</th><td>${pct(data.zones.s2.event[`${v}|${zone}`]?.brightened_pct)} / ${pct(data.zones.s2.control[`${v}|${zone}`]?.brightened_pct)}</td></tr>`).join('')
    const coh = villages.flatMap((v) => tracks.map((t) => {
      const pairs = Object.keys(data.zones.coherence[t] ?? {}).sort().slice(0, 2)
      const [a, b] = pairs.map((pr) => data.zones.coherence[t]?.[pr]?.[`${v}|${zone}`]?.mean)
      return a == null ? '' : `<tr><th>${esc(AC.villages[v]![lang])} · ${t.slice(-4).toUpperCase()}</th><td>${n(a, 2)} → ${n(b, 2)}</td></tr>`
    })).join('')
    return `<p class="an-pop-k">${AC.pop.s2[lang]}</p><table>${s2}</table><p class="an-pop-k">${AC.pop.coh[lang]}</p><table>${coh}</table>`
  }
  const sai = String(p['sai'] ?? '')
  switch (f.layer.id) {
    case 'corridors-fill':
      return `<h3>${AC.pop.corridor[lang]} ${esc(sai)}</h3>${zoneRows(`corridor_${sai}`)}<p>${n(data.exposure.zones[`corridor_${sai}`]?.buildings, 0)} ${AC.pop.buildings[lang]}</p>`
    case 'bands-fill':
      return `<h3>${AC.pop.band[lang]} ${esc(sai)}</h3>${zoneRows(`band_${sai}`)}<p>${n(data.exposure.zones[`band_${sai}`]?.buildings, 0)} ${AC.pop.buildings[lang]}</p>`
    case 'basins-fill': {
      const s = data.terrain.sais[sai]
      return `<h3>${AC.pop.basin[lang]} ${esc(sai)}</h3><table><tr><th>${AC.pop.area[lang]}</th><td>${n(s?.area_km2, 0)}</td></tr><tr><th>${AC.pop.relief[lang]}</th><td>${n(s?.relief_m, 0)}</td></tr><tr><th>${AC.pop.slope[lang]}</th><td>${n(s?.mean_slope_deg, 1)}</td></tr></table>`
    }
    case 'settlements-hit': {
      const name = String(p['name'] ?? '')
      const rows = ['corridor_A', 'corridor_C', 'corridor_D', 'elsewhere']
        .filter((z) => (data.zones.s2.event[`${name}|${z}`]?.pixels ?? 0) > 0)
        .map((z) => `<tr><th>${z === 'elsewhere' ? (lang === 'ru' ? 'вне коридоров' : 'outside corridors') : `${AC.pop.sai[lang]} ${z.slice(-1)}`}</th><td>${pct(data.zones.s2.event[`${name}|${z}`]?.brightened_pct)} / ${pct(data.zones.s2.control[`${name}|${z}`]?.brightened_pct)}</td></tr>`)
        .join('')
      return `<h3>${esc(AC.villages[name]?.[lang] ?? name)}</h3><p class="an-pop-k">${AC.pop.village[lang]}</p><table>${rows}</table>`
    }
    case 'falses-fill': {
      const t = (p['stack'] as Track | undefined) ?? c.track
      if (p['kind'] === 'real') return `<h3>${AC.pop.real[lang]}</h3><p>${AC.pop.drop[lang]} (${t.slice(-4).toUpperCase()}): <b>${n(data.falseObserved[t], 2)}</b></p>`
      const low = p['as_low'] === true || p['as_low'] === 'true'
      return `<h3>${AC.pop.copy[lang]} ${n(Number(p['n']), 0)} · ${t.slice(-4).toUpperCase()}</h3><p>${AC.pop.drop[lang]}: <b>${n(Number(p['drop']), 2)}</b> (${lang === 'ru' ? 'настоящий' : 'real'} ${n(data.falseObserved[t], 2)}) — ${low ? AC.pop.asLow[lang] : AC.pop.notLow[lang]}</p>`
    }
    default:
      return ''
  }
}
