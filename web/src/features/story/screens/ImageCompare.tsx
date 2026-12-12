import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { dataUrl } from '../../../core/data/useJson'
import type { S2Layers } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { SC } from '../screensCopy'

// The stage shows the image zoomed in and centred on central Kochkor-Ata.
const CENTRE = { lon: 72.478, lat: 41.047 }
const ZOOM = 1.9 // image width / stage width
const STAGE_ASPECT = 16 / 9

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** Position of an image with these corners so that CENTRE sits in the middle of the stage. */
function placement(corners: S2Layers['corners']) {
  const [[w, n], [e], [, s]] = [corners[0], corners[1], corners[2]]
  const fx = (CENTRE.lon - w) / (e - w)
  const fy = (mercY(n) - mercY(CENTRE.lat)) / (mercY(n) - mercY(s))
  const heightOverWidth = ((mercY(n) - mercY(s)) * 180) / Math.PI / (e - w)
  const imgH = ZOOM * heightOverWidth * STAGE_ASPECT // image height in stage heights
  return { width: `${ZOOM * 100}%`, left: `${(0.5 - fx * ZOOM) * 100}%`, top: `${(0.5 - fy * imgH) * 100}%` }
}

export function ImageCompare({ layers, before, after }: { layers: S2Layers; before: string; after: string }) {
  const lang = useLang()
  const [split, setSplit] = useState(50)
  const [mask, setMask] = useState(true)
  const stage = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const moveTo = (clientX: number) => {
    const r = stage.current?.getBoundingClientRect()
    if (!r) return
    setSplit(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)))
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    moveTo(e.clientX)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => dragging.current && moveTo(e.clientX)
  const onUp = () => {
    dragging.current = false
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2
    if (e.key === 'ArrowLeft') setSplit((v) => Math.max(0, v - step))
    else if (e.key === 'ArrowRight') setSplit((v) => Math.min(100, v + step))
    else if (e.key === 'Home') setSplit(0)
    else if (e.key === 'End') setSplit(100)
    else return
    e.preventDefault()
  }
  const b = layers.layers[before]
  const a = layers.layers[after]
  const m = layers.layers['brightened_built_up']
  if (!a || !b || !m) throw new Error('layers/s2/index.json misses an image')
  const style = placement(layers.corners)
  const label = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
  return (
    <figure className="compare">
      <div className="compare-stage" ref={stage} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <img src={dataUrl(b.file)} alt={`Sentinel-2 ${before}`} style={style} />
        <div className="compare-after" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
          <img src={dataUrl(a.file)} alt={`Sentinel-2 ${after}`} style={style} />
          {mask && <img src={dataUrl(m.file)} alt="" className="compare-mask" style={style} />}
        </div>
        <div className="compare-line" style={{ left: `${split}%` }}>
          <div
            className="compare-handle"
            role="slider"
            tabIndex={0}
            aria-label={SC.compareSlider[lang]}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(split)}
            onKeyDown={onKey}
          >
            <span aria-hidden="true">‹ ›</span>
          </div>
        </div>
        <span className="compare-tag left">
          {SC.compareBefore[lang]} · {label(before)}
        </span>
        <span className="compare-tag right">
          {SC.compareAfter[lang]} · {label(after)}
        </span>
      </div>
      <div className="compare-controls">
        <label className="check">
          <input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} /> {SC.compareMask[lang]}
        </label>
      </div>
      <figcaption className="note">{layers.source}</figcaption>
    </figure>
  )
}
