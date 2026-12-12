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
  images?: ImageLayer[]
  vectors?: VectorLayer[]
  markers?: MapMarker[]
  attribution: string
  label: string
  className?: string
}

/** A map of local images and GeoJSON only: no basemap tiles, so it works offline. */
export function LayerMap({ bounds, images = [], vectors = [], markers = [], attribution, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  // layers are rebuilt when their description changes; a stable key avoids needless rebuilds
  const key = JSON.stringify({ bounds, images, vectors, markers })
  useEffect(() => {
    if (!box.current) return
    // the effect reads its inputs from `key`, so it reruns exactly when they change
    const { bounds, images, vectors, markers } = JSON.parse(key) as Required<Pick<Props, 'bounds' | 'images' | 'vectors' | 'markers'>>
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
    const map = new MapLibre({
      container: box.current,
      style,
      bounds,
      fitBoundsOptions: { padding: 8 },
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
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(box.current)
    return () => {
      observer.disconnect()
      map.remove()
    }
  }, [key, attribution])
  return <div ref={box} className={`layermap ${className ?? ''}`} role="img" aria-label={label} />
}
