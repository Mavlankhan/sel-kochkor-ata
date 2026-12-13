import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Map as MapLibre, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import { dataUrl } from '../../core/data/useJson'
import type { Corners, S2Layers } from '../../core/data/types'
import { along, ease, END, FLIGHT_MS, lerpAngle, START_PITCH, START_ZOOM, type Cam, type Phase } from './camera'
import type { Terrain3d } from './types'

setWorkerUrl(workerUrl)


interface Props {
  terrain: Terrain3d
  /** relief shading image over the catchments (pipeline.terrain hillshade) */
  shade: { file: string; corners: Corners }
  layers: S2Layers
  animate: boolean
  skip: number // bumps when the user presses "skip"
  onPhase: (p: Phase) => void
  label: string
}

/** The 3D relief with the S2 image draped over it; the camera follows sai A's channel down to
 * the town, then the brightened built-up mask fades in. No flow is drawn: the path is where the
 * terrain sends water. */
export function TerrainFlight({ terrain, shade, layers, animate, skip, onPhase, label }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const raf = useRef(0)
  const done = useRef(false)

  useEffect(() => {
    if (!box.current) return
    const mask = layers.layers['brightened_built_up']
    const style: StyleSpecification = {
      version: 8,
      sources: {
        dem: { type: 'raster-dem', tiles: [dataUrl(terrain.tiles)], tileSize: 256, encoding: terrain.encoding, minzoom: terrain.minzoom, maxzoom: terrain.maxzoom, bounds: terrain.bounds },
        // a precomputed shading image: much cheaper per frame than a live hillshade layer
        shade: { type: 'image', url: dataUrl(shade.file), coordinates: shade.corners },
        scene: { type: 'image', url: dataUrl(terrain.image.file), coordinates: terrain.image.corners },
        mask: { type: 'image', url: dataUrl(mask?.file ?? ''), coordinates: layers.corners },
        basins: { type: 'geojson', data: dataUrl('analysis/basins.geojson') },
        corridors: { type: 'geojson', data: dataUrl('analysis/corridors.geojson') },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1116' } },
        { id: 'shade', type: 'raster', source: 'shade', paint: { 'raster-brightness-max': 0.42, 'raster-contrast': 0.25, 'raster-fade-duration': 0 } },
        { id: 'scene', type: 'raster', source: 'scene', paint: { 'raster-saturation': -0.2, 'raster-brightness-max': 0.92, 'raster-fade-duration': 0 } },
        { id: 'corridor-a', type: 'line', source: 'corridors', filter: ['==', ['get', 'sai'], 'A'], paint: { 'line-color': '#f3f5f4', 'line-width': 2.5 } },
        { id: 'mask', type: 'raster', source: 'mask', paint: { 'raster-opacity': 0, 'raster-resampling': 'nearest', 'raster-fade-duration': 0, 'raster-opacity-transition': { duration: 900, delay: 0 } } },
      ],
      sky: { 'sky-color': '#0b1116', 'horizon-color': '#1d2b35', 'fog-color': '#0b1116', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.85 },
    }
    const el = box.current
    const padding = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      return w < 760 ? { top: 0, bottom: 0, left: 0, right: 0 } : { top: h * 0.1, bottom: h * 0.12, left: w * 0.46, right: w * 0.26 }
    }
    const path = terrain.path.lonlat
    const first = along(path, 0)
    const start: Cam = animate ? { center: first.at, zoom: START_ZOOM, pitch: START_PITCH, bearing: first.heading } : END
    const map = new MapLibre({
      container: el,
      style,
      ...start,
      maxPitch: 75,
      attributionControl: { compact: true, customAttribution: `${terrain.dem} · ${terrain.image.source}` },
      interactive: false,
      fadeDuration: 0,
      canvasContextAttributes: { antialias: false },
    })
    mapRef.current = map
    map.setPadding(padding())
    const arrive = () => {
      if (done.current) return
      done.current = true
      cancelAnimationFrame(raf.current)
      map.jumpTo({ ...END, padding: padding() })
      map.setPaintProperty('mask', 'raster-opacity', 1)
      performance.mark('hero-flight-end')
      onPhase('arrived')
    }
    map.on('load', () => {
      map.setTerrain({ source: 'dem', exaggeration: 1.35 })
      if (!animate) return arrive()
      onPhase('flying')
      performance.mark('hero-flight-start') // read by the performance check
      const t0 = performance.now()
      let maskShown = false
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / FLIGHT_MS)
        const e = ease(t)
        // first 80 % along the channel, last 20 % settle into the end view over the town
        const k = Math.min(1, e / 0.8)
        const p = along(path, k)
        const settle = Math.max(0, (e - 0.8) / 0.2)
        map.jumpTo({
          center: [p.at[0] + (END.center[0] - p.at[0]) * settle, p.at[1] + (END.center[1] - p.at[1]) * settle],
          zoom: START_ZOOM + (END.zoom - START_ZOOM) * e,
          pitch: START_PITCH + (END.pitch - START_PITCH) * e,
          bearing: lerpAngle(p.heading, END.bearing, settle),
        })
        if (e > 0.85 && !maskShown) {
          maskShown = true // once: a paint change rebuilds the style
          map.setPaintProperty('mask', 'raster-opacity', 1)
        }
        if (t < 1) raf.current = requestAnimationFrame(tick)
        else arrive()
      }
      raf.current = requestAnimationFrame(tick)
    })
    const observer = new ResizeObserver(() => {
      map.resize()
      map.setPadding(padding())
    })
    observer.observe(el)
    return () => {
      cancelAnimationFrame(raf.current)
      observer.disconnect()
      map.remove()
      mapRef.current = null
      done.current = false
    }
  }, [terrain, shade, layers, animate, onPhase])

  useEffect(() => {
    const map = mapRef.current
    if (!skip || !map || done.current) return
    done.current = true
    cancelAnimationFrame(raf.current)
    map.jumpTo({ ...END, padding: map.getPadding() })
    if (map.getLayer('mask')) map.setPaintProperty('mask', 'raster-opacity', 1)
    onPhase('arrived')
  }, [skip, onPhase])

  return <div ref={box} className="flight" role="img" aria-label={label} />
}
