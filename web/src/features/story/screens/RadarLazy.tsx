import { useEffect, useRef, useState } from 'react'
import { LayerMap } from '../../../core/map/LayerMap'
import { dataUrl, useJson } from '../../../core/data/useJson'
import type { S2Layers } from '../../../core/data/types'
import { formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { SC } from '../screensCopy'
import type { SiteJson } from './analysisTypes'

/** NISAR stack data is loaded only when this block scrolls into view. */
export function RadarLazy({ stack, layers, after }: { stack: string; layers: S2Layers; after: string }) {
  const lang = useLang()
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '200px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return <div ref={ref} className="radar">{visible ? <RadarMap stack={stack} layers={layers} after={after} /> : <p className="status">{SC.radarLoad[lang]}</p>}</div>
}

function RadarMap({ stack, layers, after }: { stack: string; layers: S2Layers; after: string }) {
  const lang = useLang()
  const site = useJson<SiteJson>(`sites/${stack}.json`)
  if (site.state !== 'ready') return <p className="status">{site.state === 'error' ? site.message : SC.radarLoad[lang]}</p>
  const layer = site.data.event_story.layers.find((l) => l.id === 'coherence_change')
  const frame = layer?.frames[0]
  const scene = layers.layers[after]
  if (!layer || !frame || !scene) return <p className="status">—</p>
  const legendMax = Number((layer.legend?.labels[1] ?? '').replace('−', '-').match(/-?\d+(\.\d+)?/)?.[0])
  return (
    <figure className="map-frame">
      <LayerMap
        bounds={[72.44, 41.005, 72.53, 41.09]}
        images={[
          { id: 's2', url: dataUrl(scene.file), corners: layers.corners, saturation: -1, opacity: 0.85 },
          { id: 'coh', url: dataUrl(`sites/${stack}/${frame.file}`), corners: site.data.corners, nearest: true },
        ]}
        vectors={[
          { id: 'corridors', url: dataUrl('analysis/corridors.geojson'), kind: 'line', color: '#111418', width: 2, filter: ['==', ['get', 'sai'], 'A'] },
          { id: 'towns', url: dataUrl('analysis/settlements.geojson'), kind: 'line', color: '#111418', width: 1.5, dash: [2, 2] },
        ]}
        fallback={{ src: dataUrl('figures/coherence.jpg'), alt: SC.radarTitle[lang] }}
        attribution="NISAR (NASA/ISRO, ASF DAAC) · Sentinel-2 © ESA · OSM"
        label={SC.radarTitle[lang]}
      />
      <figcaption className="legend-inline">
        <span className="scale">
          <span>{SC.radarScaleNone[lang]}</span>
          <i className="ramp" style={{ background: `linear-gradient(90deg, transparent, ${layer.legend?.colors[1] ?? '#0000ff'})` }} />
          <span title={`sites/${stack}.json#event_story/layers/coherence_change/legend`}>
            {Number.isFinite(legendMax) ? `${formatNumber(legendMax, 1, lang)} ${SC.radarScaleTo[lang]}` : ''}
          </span>
        </span>
        <span>{SC.radarLegend[lang]} · {frame.from} → {frame.to}</span>
      </figcaption>
    </figure>
  )
}
