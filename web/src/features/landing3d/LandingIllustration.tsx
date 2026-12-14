import { useEffect, useMemo, useRef, useState } from 'react'
import type { EventDetail, Findings } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { formatDate, formatNumber, formatValue } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import { webgl2Available } from '../../core/map/webgl'
import { HC } from '../hero3d/heroCopy'
import type { FalseCorridors } from '../hero3d/types'
import { COPY } from '../story/copy'
import { valuesOf } from '../story/findings'
import { SourceIcon } from './Icons'
import { LC } from './landingCopy'
import type { ReliefMeta, SceneHandle } from './scene'
import '../../core/theme/dark.css'
import '../hero3d/hero3d.css'
import './landing.css'

export const STILL = 'figures/landing-illustration.jpg'
const DIVE_MS = 900

export interface LandingIndex {
  relief: ReliefMeta & { file: string }
  lights: string
  channels: string
}

interface Props {
  event: EventDetail
  findings: Findings
  falseCorridors: FalseCorridors
  index: LandingIndex
  go: (route: 'analysis' | 'how', dive?: boolean) => void
}

const calmNow = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** The landing: an illustration of the three catchments (three.js) behind the thesis, the key
 * figures from data/web/, what we did, and the ways into the analysis. */
export function LandingIllustration({ event, findings, falseCorridors, index, go }: Props) {
  const lang = useLang()
  const gl = useMemo(() => webgl2Available(), [])
  const calm = useMemo(() => calmNow(), [])
  const canvas = useRef<HTMLCanvasElement>(null)
  const handle = useRef<SceneHandle | null>(null)
  const [shown, setShown] = useState(false)
  const [diving, setDiving] = useState(false)

  useEffect(() => {
    if (!gl || !canvas.current) return
    let alive = true
    const el = canvas.current
    Promise.all([
      import('./scene'),
      fetch(dataUrl(index.relief.file)).then((r) => r.arrayBuffer()),
      fetch(dataUrl(index.channels)).then((r) => r.json() as Promise<{ features: { properties: { sai: string }; geometry: { coordinates: [number, number][] } }[] }>),
      fetch(dataUrl(index.lights)).then((r) => r.json() as Promise<{ features: { geometry: { coordinates: [number, number][] } }[] }>),
    ]).then(([mod, bin, ch, lights]) => {
      if (!alive) return
      handle.current = mod.start({
        canvas: el,
        meta: index.relief,
        heights: new Uint16Array(bin),
        channels: ch.features.map((f) => ({ sai: f.properties.sai, lonlat: f.geometry.coordinates })),
        lights: lights.features.flatMap((f) => f.geometry.coordinates),
        still: calm,
        onFrame: () => {
          setShown(true)
          performance.mark('landing-first-frame')
        },
      })
      if (import.meta.env.DEV) (window as unknown as { __landing?: SceneHandle }).__landing = handle.current
    })
    return () => {
      alive = false
      handle.current?.dispose()
      handle.current = null
    }
  }, [gl, calm, index])

  const open = async () => {
    if (handle.current && !calm) {
      setDiving(true)
      await handle.current.dive(DIVE_MS)
      go('analysis', true)
    } else go('analysis')
  }

  const sai = valuesOf(findings, 'sai_a')
  const pub = event.reports.find((r) => r.public && r.figures.length > 0)
  const yards = pub?.figures.find((f) => f.key === 'yards_flooded')
  const inside = pub?.figures.find((f) => f.key === 'houses_water_inside')
  const drop = falseCorridors.stacks['kochkor-ata-nisar-092d']?.observed_drop
  const sentences = COPY.heroTitle[lang].split(/(?<=\.)\s+/u)
  return (
    <section className={`lp dark${diving ? ' diving' : ''}`} aria-labelledby="landing-title">
      <div className="lp-back">
        {gl ? (
          <canvas ref={canvas} className={shown ? 'lp-canvas shown' : 'lp-canvas'} role="img" aria-label={LC.caption[lang]} />
        ) : (
          <img className="lp-still" src={dataUrl(STILL)} alt={LC.caption[lang]} />
        )}
        <div className="hero3d-shade" aria-hidden="true" />
      </div>
      <div className="hero3d-grid landing lp-grid">
        <div className="glass glass-title in" style={{ ['--d' as string]: '0ms' }}>
          <p className="h3-kicker">
            <span className="when">
              {formatDate(event.date, lang)} · {COPY.about[lang]} {event.time_local}
            </span>{' '}
            · {event.place[lang]}
          </p>
          <h1 id="landing-title">
            {sentences.map((s, i) => (
              <span className="line" key={i}>
                <span style={{ ['--d' as string]: `${250 + i * 220}ms` }}>{s}</span>
              </span>
            ))}
          </h1>
          <p className="h3-sub">{HC.kicker[lang]}</p>
          <div className="landing-actions">
            <button type="button" className="start" onClick={open}>
              {LC.open[lang]} →
            </button>
            <button type="button" className="skip ghost" onClick={() => go('how')}>
              {LC.how[lang]}
            </button>
          </div>
        </div>
        <ul className="kpis" aria-label={lang === 'ru' ? 'Ключевые показатели' : 'Key figures'}>
          {yards && inside && (
            <li className="glass kpi in" style={{ ['--d' as string]: '500ms' }}>
              <p className="kpi-n">
                <span title={`event.json#reports/${pub?.id}/yards_flooded`}>{formatNumber(yards.value, 0, lang)}</span>
                <span className="kpi-slash"> / </span>
                <span title={`event.json#reports/${pub?.id}/houses_water_inside`}>{formatNumber(inside.value, 0, lang)}</span>
              </p>
              <p className="kpi-l">
                {HC.kpiYards[lang]} / {HC.kpiInside[lang]}
              </p>
              <p className="kpi-s">{pub?.label[lang]}</p>
            </li>
          )}
          {sai['s2_event'] && sai['s2_control'] && (
            <li className="glass kpi kpi-signal in" style={{ ['--d' as string]: '650ms' }}>
              <p className="kpi-n" title={sai['s2_event'].source}>
                {formatValue(sai['s2_event'], lang)}&nbsp;%
              </p>
              <p className="kpi-l">
                {HC.kpiS2[lang]} <span title={sai['s2_control'].source}>{formatValue(sai['s2_control'], lang)}&nbsp;%</span>
              </p>
            </li>
          )}
          {drop != null && (
            <li className="glass kpi in" style={{ ['--d' as string]: '800ms' }}>
              <p className="kpi-n" title="analysis/false-corridors.json#stacks/kochkor-ata-nisar-092d/observed_drop">
                {formatNumber(drop, 2, lang)}
              </p>
              <p className="kpi-l">{HC.kpiCoh[lang]}</p>
            </li>
          )}
          {sai['fc092'] && sai['fc156'] && (
            <li className="glass kpi in" style={{ ['--d' as string]: '950ms' }}>
              <p className="kpi-n">
                <span title={sai['fc092'].source}>{formatValue(sai['fc092'], lang)}</span> {HC.and[lang]} <span title={sai['fc156'].source}>{formatValue(sai['fc156'], lang)}</span>
                <span className="kpi-of"> {HC.of100[lang]}</span>
              </p>
              <p className="kpi-l">{HC.kpiFalse[lang]}</p>
            </li>
          )}
        </ul>
        <div className="lp-foot">
          <ol className="lp-steps" aria-label={LC.stepsTitle[lang]}>
            {LC.steps.map((s, i) => (
              <li key={i} className="glass lp-step in" style={{ ['--d' as string]: `${1100 + i * 140}ms` }}>
                <span className="lp-icons">
                  {s.icons.map((k) => (
                    <SourceIcon key={k} kind={k} />
                  ))}
                </span>
                <span>
                  <b>{s.title[lang]}</b>
                  <span className="lp-step-t">{s.text[lang]}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="lp-caption">
            {LC.caption[lang]}
            {(!gl || calm) && <> · {LC.still[lang]}</>}
          </p>
        </div>
      </div>
    </section>
  )
}
