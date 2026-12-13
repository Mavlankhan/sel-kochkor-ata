import { useCallback, useMemo, useState } from 'react'
import type { EventDetail, Findings, S2Layers } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { formatDate, formatNumber, formatValue } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import { webgl2Available } from '../../core/map/webgl'
import { COPY } from '../story/copy'
import { valuesOf } from '../story/findings'
import { HC } from './heroCopy'
import type { Phase } from './camera'
import { TerrainFlight } from './TerrainFlight'
import type { FalseCorridors, Terrain3d } from './types'
import '../../core/theme/dark.css'
import './hero3d.css'


function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

interface Props {
  event: EventDetail
  findings: Findings
  layers: S2Layers
  terrain: Terrain3d
  shade: { file: string; corners: [[number, number], [number, number], [number, number], [number, number]] }
  falseCorridors: FalseCorridors
}

export function Hero3D({ event, findings, layers, terrain, shade, falseCorridors }: Props) {
  const lang = useLang()
  const gl = useMemo(() => webgl2Available(), [])
  const calm = useMemo(() => reducedMotion(), [])
  const [phase, setPhase] = useState<Phase>(calm || !gl ? 'arrived' : 'flying')
  const [skip, setSkip] = useState(0)
  const onPhase = useCallback((p: Phase) => setPhase(p), [])
  const sai = valuesOf(findings, 'sai_a')
  const pub = event.reports.find((r) => r.public && r.figures.length > 0)
  const yards = pub?.figures.find((f) => f.key === 'yards_flooded')
  const inside = pub?.figures.find((f) => f.key === 'houses_water_inside')
  const drop = falseCorridors.stacks['kochkor-ata-nisar-092d']?.observed_drop
  const s2 = sai['s2_event']
  const s2c = sai['s2_control']
  const fc092 = sai['fc092']
  const fc156 = sai['fc156']
  const title = COPY.heroTitle[lang]
  const sentences = title.split(/(?<=\.)\s+/u)
  return (
    <section className="hero3d dark" aria-labelledby="hero3d-title">
      {gl ? (
        <TerrainFlight terrain={terrain} shade={shade} layers={layers} animate={!calm} skip={skip} onPhase={onPhase} label={COPY.mapLabel[lang]} />
      ) : (
        <figure className="flight still">
          <img src={dataUrl('figures/s2-after.jpg')} alt={COPY.mapLabel[lang]} />
        </figure>
      )}
      <div className="hero3d-shade" aria-hidden="true" />
      <div className="hero3d-grid">
        <div className="glass glass-title in" style={{ ['--d' as string]: '0ms' }}>
          <p className="h3-kicker">
            <span className="when">
              {formatDate(event.date, lang)} · {COPY.about[lang]} {event.time_local}
            </span>{' '}
            · {event.place[lang]}
          </p>
          <h1 id="hero3d-title">
            {sentences.map((s, i) => (
              <span className="line" key={i}>
                <span style={{ ['--d' as string]: `${250 + i * 220}ms` }}>{s}</span>
              </span>
            ))}
          </h1>
          <p className="h3-sub">{HC.kicker[lang]}</p>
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
          {s2 && s2c && (
            <li className="glass kpi kpi-signal in" style={{ ['--d' as string]: '650ms' }}>
              <p className="kpi-n" title={s2.source}>
                {formatValue(s2, lang)}&nbsp;%
              </p>
              <p className="kpi-l">
                {HC.kpiS2[lang]} <span title={s2c.source}>{formatValue(s2c, lang)}&nbsp;%</span>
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
          {fc092 && fc156 && (
            <li className="glass kpi in" style={{ ['--d' as string]: '950ms' }}>
              <p className="kpi-n">
                <span title={fc092.source}>{formatValue(fc092, lang)}</span> {HC.and[lang]} <span title={fc156.source}>{formatValue(fc156, lang)}</span>
                <span className="kpi-of"> {HC.of100[lang]}</span>
              </p>
              <p className="kpi-l">{HC.kpiFalse[lang]}</p>
            </li>
          )}
        </ul>
        <div className="hero3d-foot">
          <p className="glass chip in" style={{ ['--d' as string]: '300ms' }} aria-live="polite">
            <i className={phase === 'arrived' ? 'dot dot-signal' : 'dot'} />
            {phase === 'arrived' ? HC.arrivedCaption[lang] : HC.pathCaption[lang]}
            {phase === 'arrived' && layers.layers['brightened_built_up']?.to && (
              <span className="chip-date">
                {' '}
                · {formatDate(layers.layers['brightened_built_up']?.from ?? '', lang)} → {formatDate(layers.layers['brightened_built_up']?.to ?? '', lang)}
              </span>
            )}
          </p>
          {phase === 'flying' && (
            <button type="button" className="skip" onClick={() => setSkip((n) => n + 1)}>
              {HC.skip[lang]}
            </button>
          )}
          {(!gl || calm) && <p className="glass chip muted">{HC.staticNote[lang]}</p>}
        </div>
      </div>
    </section>
  )
}
