import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  AttributionControl,
  Map as MapLibre,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type LayerSpecification,
  type SourceSpecification,
  type StyleSpecification,
} from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import type { Corners } from '../data/types'
import './LayerMap.css'
import { webgl2Available } from './webgl'

// Vite moves MapLibre's script without its worker; without this, GeoJSON layers never draw.
setWorkerUrl(workerUrl)

export interface ImageLayer {
  id: string
  url: string
  corners: Corners
  opacity?: number
  saturation?: number
  nearest?: boolean
  visible?: boolean
}

export interface VectorLayer {
  id: string
  url: string
  kind: 'line' | 'fill'
  color: string | ExpressionSpecification
  width?: number
  dash?: number[]
  opacity?: number
  filter?: ExpressionSpecification
}

export interface MapMarker {
  lon: number
  lat: number
  label: string
}

interface Props {
  bounds: [number, number, number, number]
  /** contain: the whole box is visible; cover: the box fills the frame (edges cropped). */
  fit?: 'contain' | 'cover'
  /** The view can never leave this box (e.g. the inner part of an image, away from its
   * nodata edges). */
  maxBounds?: [number, number, number, number]
  images?: ImageLayer[]
  vectors?: VectorLayer[]
  markers?: MapMarker[]
  attribution: string
  label: string
  className?: string
  /** shown instead of the map when the browser has no WebGL2 */
  fallback?: { src: string; alt: string }
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** Centre and zoom that show `b` in a w x h frame: whole (contain) or filling it (cover).
 * MapLibre's world is 512 px wide at zoom 0. */
function camera(b: [number, number, number, number], fit: 'contain' | 'cover', w: number, h: number) {
  const [west, south, east, north] = b
  const fx = (east - west) / 360
  const fy = (mercY(north) - mercY(south)) / (2 * Math.PI)
  const zw = Math.log2(Math.max(w, 1) / (512 * fx))
  const zh = Math.log2(Math.max(h, 1) / (512 * fy))
  const yMid = (mercY(north) + mercY(south)) / 2
  const lat = (Math.atan(Math.sinh(yMid)) * 180) / Math.PI
  return { center: [(west + east) / 2, lat] as [number, number], zoom: fit === 'cover' ? Math.max(zw, zh) : Math.min(zw, zh) }
}

/** A map of local images and GeoJSON only: no basemap tiles, so it works offline. */
export function LayerMap(props: Props) {
  if (!webgl2Available()) return <StaticMap {...props} />
  return <LiveMap {...props} />
}

function StaticMap({ fallback, label, className }: Props) {
  return (
    <div className={`layermap layermap-static ${className ?? ''}`} role="img" aria-label={label}>
      {fallback ? <img src={fallback.src} alt={fallback.alt} /> : <p>{label} (WebGL2)</p>}
    </div>
  )
}

function LiveMap({ bounds, fit = 'contain', maxBounds, images = [], vectors = [], markers = [], attribution, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  // layers are rebuilt when their description changes; a stable key avoids needless rebuilds
  const key = JSON.stringify({ bounds, fit, maxBounds, images, vectors, markers })
  useEffect(() => {
    if (!box.current) return
    // the effect reads its inputs from `key`, so it reruns exactly when they change
    const { bounds, fit, maxBounds, images, vectors, markers } = JSON.parse(key) as Required<Pick<Props, 'bounds' | 'fit' | 'images' | 'vectors' | 'markers'>> & Pick<Props, 'maxBounds'>
    const sources: Record<string, SourceSpecification> = {}
    const layers: LayerSpecification[] = [{ id: 'bg', type: 'background', paint: { 'background-color': '#e7e9e4' } }]
    for (const im of images) {
      sources[im.id] = { type: 'image', url: im.url, coordinates: im.corners }
      layers.push({
        id: im.id,
        type: 'raster',
        source: im.id,
        layout: { visibility: im.visible === false ? 'none' : 'visible' },
        paint: {
          'raster-opacity': im.opacity ?? 1,
          'raster-saturation': im.saturation ?? 0,
          'raster-resampling': im.nearest ? 'nearest' : 'linear',
          'raster-fade-duration': 0,
        },
      })
    }
    for (const v of vectors) {
      sources[v.id] ??= { type: 'geojson', data: v.url }
      const common = { id: `${v.id}-${v.kind}`, source: v.id, ...(v.filter ? { filter: v.filter } : {}) }
      layers.push(
        v.kind === 'fill'
          ? { ...common, type: 'fill', paint: { 'fill-color': v.color, 'fill-opacity': v.opacity ?? 0.3 } }
          : {
              ...common,
              type: 'line',
              paint: { 'line-color': v.color, 'line-width': v.width ?? 2, ...(v.dash ? { 'line-dasharray': v.dash } : {}) },
            },
      )
    }
    const style: StyleSpecification = { version: 8, sources, layers }
    const el = box.current
    const map = new MapLibre({
      container: el,
      style,
      ...camera(bounds, fit, el.clientWidth, el.clientHeight),
      ...(maxBounds ? { maxBounds } : {}),
      attributionControl: false,
      scrollZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new AttributionControl({ compact: true, customAttribution: attribution }))
    for (const m of markers) {
      const el = document.createElement('div')
      el.className = 'layermap-label'
      el.textContent = m.label
      new Marker({ element: el }).setLngLat([m.lon, m.lat]).addTo(map)
    }
    // the container changes size with fonts, the viewport and the layout; keep the canvas in step
    const observer = new ResizeObserver(() => {
      map.resize()
      map.jumpTo(camera(bounds, fit, el.clientWidth, el.clientHeight))
    })
    observer.observe(box.current)
    return () => {
      observer.disconnect()
      map.remove()
    }
  }, [key, attribution])
  return <div ref={box} className={`layermap ${className ?? ''}`} role="img" aria-label={label} />
}
