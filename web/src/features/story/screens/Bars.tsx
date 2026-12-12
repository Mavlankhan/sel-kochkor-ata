import { formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'

/** Bar chart. `marker` draws the event time as a line at the start of that bar;
 * `highlight` colours one bar (the day of the event). */
export function Bars({ values, labels, marker, highlight, unit, label }: { values: number[]; labels: string[]; marker?: number; highlight?: number; unit: string; label: string }) {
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

