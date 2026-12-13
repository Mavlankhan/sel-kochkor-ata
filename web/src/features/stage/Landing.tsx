import type { EventDetail, Findings } from '../../core/data/types'
import { formatDate, formatNumber, formatValue } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import { HC } from '../hero3d/heroCopy'
import type { FalseCorridors } from '../hero3d/types'
import { COPY } from '../story/copy'
import { valuesOf } from '../story/findings'
import { STC } from './stageCopy'

interface Props {
  event: EventDetail
  findings: Findings
  falseCorridors: FalseCorridors
  intro: 'loading' | 'playing' | 'done'
  still: boolean
  onStart: () => void
  onHow: () => void
  onSkip: () => void
}

/** The landing over the 3D relief: the thesis, four key figures from data/web/, "Start". */
export function Landing({ event, findings, falseCorridors, intro, still, onStart, onHow, onSkip }: Props) {
  const lang = useLang()
  const sai = valuesOf(findings, 'sai_a')
  const pub = event.reports.find((r) => r.public && r.figures.length > 0)
  const yards = pub?.figures.find((f) => f.key === 'yards_flooded')
  const inside = pub?.figures.find((f) => f.key === 'houses_water_inside')
  const drop = falseCorridors.stacks['kochkor-ata-nisar-092d']?.observed_drop
  const s2 = sai['s2_event']
  const s2c = sai['s2_control']
  const fc092 = sai['fc092']
  const fc156 = sai['fc156']
  const sentences = COPY.heroTitle[lang].split(/(?<=\.)\s+/u)
  return (
    <div className="hero3d-grid landing">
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
          <button type="button" className="start" onClick={onStart}>
            {STC.open[lang]} →
          </button>
          <button type="button" className="skip ghost" onClick={onHow}>
            {STC.how[lang]}
          </button>
          {intro === 'playing' && (
            <button type="button" className="skip ghost" onClick={onSkip}>
              {HC.skip[lang]}
            </button>
          )}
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
        <p className="glass chip in" style={{ ['--d' as string]: '300ms' }}>
          <i className="dot" /> {STC.channelCaption[lang]}
        </p>
        {intro === 'done' && (
          <p className="glass chip in">
            <i className="dot dot-signal" /> {HC.arrivedCaption[lang]}
          </p>
        )}
        {still && <p className="glass chip muted">{STC.stillNote[lang]}</p>}
      </div>
    </div>
  )
}
