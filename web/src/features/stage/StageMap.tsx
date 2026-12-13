import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Map as MapLibre, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Corners, S2Layers } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import type { Terrain3d } from '../hero3d/types'
import { INTRO_MS, introA, introB, type Intro, type IntroVariant } from './intro'
import { SECTIONS, type Cam, type Overlays, type Pad, type Section } from './sections'

setWorkerUrl(workerUrl)

const FLY_MS = 1500
const FADE_MS = 700
const OVERLAY_MS = 800

interface Props {
  section: Section
  terrain: Terrain3d
  shade: { file: string; corners: Corners }
  layers: S2Layers
  animate: boolean // false: reduced motion — no intro, no flights, jumps only
  variant: IntroVariant
  skip: number // bumps when the user skips the intro
  onIntro: (state: 'loading' | 'playing' | 'done') => void
  label: string
}

type PaintProp = Parameters<MapLibre['setPaintProperty']>[1]
const OVERLAY_PAINT: Record<keyof Overlays, [string, PaintProp]> = {
  shade: ['shade', 'raster-opacity'],
  scene: ['scene', 'raster-opacity'],
  mask: ['mask', 'raster-opacity'],
  channel: ['channel', 'line-opacity'],
  basins: ['basins', 'line-opacity'],
}

/** The one map of the app: created once, never rebuilt. Sections move its camera (flyTo) and
 * fade its overlays; the first view fades in only after the relief and the image have loaded,
 * so nothing grey or half-drawn is ever on screen. */
export function StageMap({ section, terrain, shade, layers, animate, variant, skip, onIntro, label }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const introRef = useRef<Intro | null>(null)
  const raf = useRef(0)
  const playing = useRef(false)
  const pending = useRef(0) // timer of an intro about to start (after the fade-in)
  const shown = useRef<Overlays | null>(null)
  const sectionRef = useRef(section)
  sectionRef.current = section
  const [ready, setReady] = useState(false)

  const padOf = (p: Pad) => {
    const el = box.current
    if (!el) return { top: 0, bottom: 0, left: 0, right: 0 }
    const w = el.clientWidth
    const h = el.clientHeight
    if (w < 760) return { top: 0, bottom: 0, left: 0, right: 0 }
    return { top: h * p.top, bottom: h * p.bottom, left: w * p.left, right: w * p.right }
  }
  const camOf = (s: Section): Cam => (s.id === 'landing' && introRef.current ? introRef.current.end : s.cam)

  const setOverlays = (map: MapLibre, o: Overlays, instant: boolean) => {
    for (const k of Object.keys(OVERLAY_PAINT) as (keyof Overlays)[]) {
      if (shown.current && shown.current[k] === o[k]) continue
      const [layer, prop] = OVERLAY_PAINT[k]
      map.setPaintProperty(layer, `${prop}-transition` as PaintProp, { duration: instant ? 0 : OVERLAY_MS, delay: 0 })
      map.setPaintProperty(layer, prop, o[k])
    }
    shown.current = { ...o }
  }

  // create the map once
  useEffect(() => {
    const el = box.current
    if (!el) return
    const mask = layers.layers['brightened_built_up']
    const path = terrain.path.lonlat as [number, number][]
    introRef.current = variant === 'a' ? introA(path) : introB(SECTIONS[0]!.cam)
    const first = sectionRef.current
    const startCam = first.id === 'landing' && animate ? introRef.current.start : camOf(first)
    const zero = { 'raster-opacity': 0, 'raster-fade-duration': 0 }
    const style: StyleSpecification = {
      version: 8,
      sources: {
        dem: { type: 'raster-dem', tiles: [dataUrl(terrain.tiles)], tileSize: 256, encoding: terrain.encoding, minzoom: terrain.minzoom, maxzoom: terrain.maxzoom, bounds: terrain.bounds },
        shade: { type: 'image', url: dataUrl(shade.file), coordinates: shade.corners },
        scene: { type: 'image', url: dataUrl(terrain.image.file), coordinates: terrain.image.corners },
        mask: { type: 'image', url: dataUrl(mask?.file ?? ''), coordinates: layers.corners },
        channel: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path } } },
        basins: { type: 'geojson', data: dataUrl('analysis/basins.geojson') },
      },
      layers: [
        // outside the image the ground is the page's own dark colour, never grey
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1116' } },
        { id: 'shade', type: 'raster', source: 'shade', paint: { ...zero, 'raster-brightness-max': 0.42, 'raster-contrast': 0.25 } },
        { id: 'scene', type: 'raster', source: 'scene', paint: { ...zero, 'raster-saturation': -0.2, 'raster-brightness-max': 0.92 } },
        { id: 'basins', type: 'line', source: 'basins', paint: { 'line-color': '#c3ccd1', 'line-width': 2, 'line-opacity': 0 } },
        { id: 'channel', type: 'line', source: 'channel', paint: { 'line-color': '#f3f5f4', 'line-width': 2.5, 'line-opacity': 0 } },
        { id: 'mask', type: 'raster', source: 'mask', paint: { ...zero, 'raster-resampling': 'nearest' } },
      ],
      sky: { 'sky-color': '#0b1116', 'horizon-color': '#0b1116', 'fog-color': '#0b1116', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.8 },
    }
    const map = new MapLibre({
      container: el,
      style,
      ...startCam,
      maxPitch: 70,
      attributionControl: { compact: true, customAttribution: `${terrain.dem} · ${terrain.image.source}` },
      interactive: false,
      fadeDuration: 0,
      canvasContextAttributes: { antialias: false },
    })
    mapRef.current = map
    if (import.meta.env.DEV) (window as unknown as { __stage?: MapLibre }).__stage = map
    map.setPadding(padOf(first.pad))
    onIntro('loading')

    const runIntro = (intro: Intro) => {
      playing.current = true
      onIntro('playing')
      performance.mark('hero-flight-start') // read by the performance check
      const t0 = performance.now()
      let channelOn = false
      let maskOn = false
      const tick = (now: number) => {
        if (!playing.current) return
        const t = Math.min(1, (now - t0) / INTRO_MS)
        map.jumpTo(intro.at(t))
        // overlays change once each (a paint change per frame would rebuild the style)
        if (!channelOn && t >= intro.channelFrom) {
          channelOn = true
          map.setPaintProperty('channel', 'line-opacity-transition', { duration: 2000, delay: 0 })
          map.setPaintProperty('channel', 'line-opacity', 1)
        }
        if (!maskOn && t >= intro.maskFrom) {
          maskOn = true
          map.setPaintProperty('mask', 'raster-opacity-transition', { duration: 1200, delay: 0 })
          map.setPaintProperty('mask', 'raster-opacity', 1)
        }
        if (t < 1) raf.current = requestAnimationFrame(tick)
        else finishIntro()
      }
      raf.current = requestAnimationFrame(tick)
    }
    const finishIntro = () => {
      playing.current = false
      cancelAnimationFrame(raf.current)
      const s = sectionRef.current
      shown.current = null
      setOverlays(map, s.overlays, true)
      performance.mark('hero-flight-end')
      onIntro('done')
    }

    map.on('load', () => {
      // credits folded behind the (i) button on phones
      if (el.clientWidth < 760) el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      map.setTerrain({ source: 'dem', exaggeration: 1.35 })
      const s = sectionRef.current
      const intro = s.id === 'landing' && animate ? introRef.current : null
      // the scene is drawn hidden; it appears only once the relief and the images are in
      setOverlays(map, intro ? { ...s.overlays, channel: 0, mask: 0 } : s.overlays, true)
      map.once('idle', () => {
        setReady(true)
        if (intro) {
          pending.current = window.setTimeout(() => {
            pending.current = 0
            runIntro(intro)
          }, FADE_MS)
        }
        else {
          performance.mark('hero-flight-end')
          onIntro('done')
        }
      })
    })
    const observer = new ResizeObserver(() => {
      map.resize()
      if (!playing.current) map.setPadding(padOf(sectionRef.current.pad))
    })
    observer.observe(el)
    return () => {
      playing.current = false
      window.clearTimeout(pending.current)
      cancelAnimationFrame(raf.current)
      observer.disconnect()
      map.remove()
      mapRef.current = null
    }
    // the map is created once; section changes are handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // a new section: fly there and fade the overlays
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (pending.current) {
      if (section.id === 'landing') return // the intro is about to start from its own first frame
      window.clearTimeout(pending.current) // left the landing before it started
      pending.current = 0
      onIntro('done')
    }
    if (playing.current) {
      if (section.id === 'landing') return
      playing.current = false // leaving the landing during the intro ends it
      cancelAnimationFrame(raf.current)
      onIntro('done')
    }
    const cam = camOf(section)
    const opts = { ...cam, padding: padOf(section.pad) }
    if (animate) map.flyTo({ ...opts, duration: FLY_MS, curve: 1.2, essential: false })
    else map.jumpTo(opts)
    setOverlays(map, section.overlays, !animate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, ready])

  // skip the intro
  useEffect(() => {
    const map = mapRef.current
    if (!skip || !map || !playing.current || !introRef.current) return
    playing.current = false
    cancelAnimationFrame(raf.current)
    map.jumpTo({ ...introRef.current.end, padding: padOf(sectionRef.current.pad) })
    shown.current = null
    setOverlays(map, sectionRef.current.overlays, true)
    performance.mark('hero-flight-end')
    onIntro('done')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip])

  return <div ref={box} className={ready ? 'stage-map ready' : 'stage-map'} role="img" aria-label={label} />
}
