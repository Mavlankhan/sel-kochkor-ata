import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapLibre, Marker, NavigationControl, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef } from 'react'
import { dataUrl } from '../../../core/data/useJson'
import type { Corners, EventDetail, S2Layers } from '../../../core/data/types'
import './S2Map.css'

// Vite moves MapLibre's script without its worker; without this, GeoJSON layers never draw.
setWorkerUrl(workerUrl)

interface Props {
  layers: S2Layers
  event: EventDetail
  date: string
  showBrightened: boolean
  label: string
}

/** Sentinel-2 scene + brightened built-up mask + sai A corridor outline. No external basemap,
 * so the map works offline from the built site. */
export function S2Map({ layers, event, date, showBrightened, label }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current) return
    const corners: Corners = layers.corners
    const scene = layers.layers[date]
    const mask = layers.layers['brightened_built_up']
    if (!scene || !mask) throw new Error(`layers/s2/index.json has no ${date} or mask`)
    const style: StyleSpecification = {
      version: 8,
      sources: {
        scene: { type: 'image', url: dataUrl(scene.file), coordinates: corners },
        mask: { type: 'image', url: dataUrl(mask.file), coordinates: corners },
        corridors: { type: 'geojson', data: dataUrl('analysis/corridors.geojson') },
        towns: { type: 'geojson', data: dataUrl('analysis/settlements.geojson') },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#e7e9e4' } },
        { id: 'scene', type: 'raster', source: 'scene', paint: { 'raster-saturation': -0.45, 'raster-fade-duration': 0 } },
        { id: 'towns', type: 'line', source: 'towns', paint: { 'line-color': '#ffffff', 'line-width': 1.5, 'line-dasharray': [2, 2] } },
        { id: 'mask', type: 'raster', source: 'mask', layout: { visibility: showBrightened ? 'visible' : 'none' }, paint: { 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } },
        { id: 'corridor-a', type: 'line', source: 'corridors', filter: ['==', ['get', 'sai'], 'A'], paint: { 'line-color': '#111418', 'line-width': 3 } },
      ],
    }
    const map = new MapLibre({
      container: box.current,
      style,
      bounds: [72.452, 41.018, 72.515, 41.078],
      fitBoundsOptions: { padding: 8 },
      attributionControl: false,
      scrollZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new AttributionControl({ compact: true, customAttribution: 'Sentinel-2 L2A © ESA Copernicus · OSM' }))
    for (const s of event.settlements) {
      if (s.lon == null || s.lat == null) continue
      const el = document.createElement('div')
      el.className = 's2map-town'
      el.textContent = s.names[0] ?? ''
      new Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map)
    }
    // the container changes size with fonts, the viewport and the layout; keep the canvas in step
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(box.current)
    return () => {
      observer.disconnect()
      map.remove()
    }
  }, [layers, event, date, showBrightened])
  return <div ref={box} className="s2map" role="img" aria-label={label} />
}
