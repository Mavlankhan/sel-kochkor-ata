import type { Findings } from '../../../core/data/types'
import { formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { Template } from '../components/Template'
import { findingOf } from '../findings'
import { SC } from '../screensCopy'
import type { RainJson } from './analysisTypes'
import { Section } from './Section'

const LOCAL_H = 6 // Asia/Bishkek

/** Bar chart. `marker` draws the event time as a line at the start of that bar;
 * `highlight` colours one bar (the day of the event). */
function Bars({ values, labels, marker, highlight, unit, label }: { values: number[]; labels: string[]; marker?: number; highlight?: number; unit: string; label: string }) {
  const lang = useLang()
  const w = 960
  const h = 260
  const pad = { l: 48, r: 12, t: 16, b: 40 }
  const max = Math.max(...values, 0.1)
  const bw = (w - pad.l - pad.r) / values.length
  const y = (v: number) => pad.t + (h - pad.t - pad.b) * (1 - v / max)
  const ticks = [0, max / 2, max]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className="grid" />
          <text x={pad.l - 6} y={y(t) + 5} className="axis" textAnchor="end">
            {formatNumber(t, 1, lang)}
          </text>
        </g>
      ))}
      {values.map((v, i) => (
        <rect key={i} x={pad.l + i * bw + 1} y={y(v)} width={Math.max(bw - 2, 1)} height={h - pad.b - y(v)} className={i === highlight ? 'bar hit' : 'bar'}>
          <title>
            {labels[i]}: {formatNumber(v, 2, lang)} {unit}
          </title>
        </rect>
      ))}
      {marker !== undefined && (
        <line x1={pad.l + marker * bw} x2={pad.l + marker * bw} y1={pad.t - 6} y2={h - pad.b} className="event-line" />
      )}
      {labels.map((l, i) => (i % Math.ceil(labels.length / 8) === 0 || i === marker || i === highlight ? (
        <text key={i} x={i === marker ? pad.l + i * bw : pad.l + i * bw + bw / 2} y={h - 14} className={i === marker || i === highlight ? 'axis strong' : 'axis'} textAnchor="middle">
          {l}
        </text>
      ) : null))}
    </svg>
  )
}

export function RainScreen({ rain, findings }: { rain: RainJson; findings: Findings }) {
  const lang = useLang()
  const days = Object.keys(rain.daily_mm).sort()
  const eventDay = rain.event_time_utc.slice(0, 10)
  const daily = days.filter((d) => d <= eventDay)
  const half = Object.keys(rain.half_hourly_mm).sort().filter((t) => t.startsWith(eventDay))
  const local = (t: string) => {
    const d = new Date(t)
    d.setUTCHours(d.getUTCHours() + LOCAL_H)
    return d.toISOString().slice(11, 16)
  }
  // the half hour that starts at the event time: the line is drawn at its start
  const eventIdx = half.findIndex((t) => t.slice(11, 16) === rain.event_time_utc.slice(11, 16))
  return (
    <Section id="rain" title={SC.rainTitle[lang]} tone="surface">
      <p className="lead">
        <Template text={findingOf(findings, 'rain')} values={findingOf(findings, 'rain').values} />
      </p>
      <figure className="figure">
        <figcaption>{SC.rainHalf[lang]}</figcaption>
        <Bars
          values={half.map((t) => rain.half_hourly_mm[t]?.['A'] ?? 0)}
          labels={half.map(local)}
          marker={eventIdx >= 0 ? eventIdx : undefined}
          unit={lang === 'ru' ? 'мм' : 'mm'}
          label={SC.rainHalf[lang]}
        />
        <p className="note">
          <span className="key-line" /> {SC.rainEvent[lang]} · {SC.rainCell[lang]}
        </p>
      </figure>
      <figure className="figure">
        <figcaption>{SC.rainDaily[lang]}</figcaption>
        <Bars
          values={daily.map((d) => rain.daily_mm[d]?.['A'] ?? 0)}
          labels={daily.map((d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`)}
          highlight={daily.length - 1}
          unit={lang === 'ru' ? 'мм' : 'mm'}
          label={SC.rainDaily[lang]}
        />
      </figure>
    </Section>
  )
}
