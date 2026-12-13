import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { EventDetail, FindingValue, Findings } from '../../core/data/types'
import { formatNumber } from '../../core/i18n/format'
import { useLang, type Lang } from '../../core/i18n/lang'
import { valuesOf } from '../story/findings'
import type { NisarZonesJson, RainJson, S1Json, S2ChangeJson, SettlementZonesJson } from '../story/screens/analysisTypes'
import { Num } from '../story/screens/Num'
import { TC } from './timelineCopy'
import '../../core/theme/dark.css'
import './timeline.css'

/** The week from the event day: half-hourly IMERG rain over sai A's catchment drawing itself
 * along the time axis, and every image pass over the villages with what it showed on built-up
 * land in corridor A (the same numbers and verdicts as the cross-check matrix). Days with no
 * half-hourly rain in data/web are hatched and labelled, not filled in. */

const LOCAL_H = 6 // Asia/Bishkek, UTC+6
const DAYS = 7
const HOUR = 3_600_000
const HALF = HOUR / 2
const SWEEP_MS = 2400 // the time axis is "drawn" left to right in this long
const T092 = 'kochkor-ata-nisar-092d'
const T156 = 'kochkor-ata-nisar-156a'
const SZ = 'analysis/settlement-zones.json'
const NZ = 'analysis/nisar-zones.json'
const KA = 'Кочкор-Ата|corridor_A'

type Verdict = 'seen' | 'unclear' | 'unseen' | 'before'
interface NumSpec { value: number | null | undefined; digits: number; source: string; suffix?: string }
interface Line { verdict: Verdict; text: string; parts: NumSpec[]; joiner?: string; tail?: string }
interface Pass { key: string; sensor: string; short: string; date: string; at: number; when: ReactNode; lines: Line[] }

export interface TimelineProps {
  event: EventDetail
  rain: RainJson
  findings: Findings
  zones: SettlementZonesJson
  nisar: NisarZonesJson
  s1: S1Json
  s2: S2ChangeJson
}

const ms = (iso: string) => Date.parse(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`)
const dayMonth = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`
const localClock = (t: number) => new Date(t + LOCAL_H * HOUR).toISOString().slice(11, 16)
const localDay = (t: number) => dayMonth(new Date(t + LOCAL_H * HOUR).toISOString())

function fv(v: FindingValue | undefined): NumSpec {
  return { value: typeof v?.value === 'number' ? v.value : null, digits: v?.digits ?? 0, source: v?.source ?? '' }
}

function after(v: FindingValue | undefined, unit: 'hours' | 'days', lang: Lang): ReactNode {
  const n = fv(v)
  return (
    <>
      {TC.after[lang]} <Num {...n} /> {TC[unit][lang]}
    </>
  )
}

function passes(p: TimelineProps, lang: Lang, tEvent: number): Pass[] {
  const win = valuesOf(p.findings, 'window')
  const stackDate = (id: string) => p.event.stacks.find((s) => s.id === id)?.event_pair?.[1] ?? ''
  const coh = (track: string): Line => {
    const pairs = Object.keys(p.zones.coherence[track] ?? {}).sort().slice(0, 2)
    return {
      verdict: 'seen',
      text: TC.coherence[lang],
      joiner: ' → ',
      parts: pairs.map((pr) => ({ value: p.zones.coherence[track]?.[pr]?.[KA]?.mean, digits: 2, source: `${SZ}#coherence/${track}/${pr}/${KA}/mean` })),
    }
  }
  const nisarBright = (track: string, verdict: Verdict, withBand: boolean): Line => {
    const pair = Object.keys(p.nisar.stacks[track]?.pairs ?? {}).sort()[1] ?? ''
    const cell = (c: string): NumSpec => ({
      value: p.nisar.stacks[track]?.pairs[pair]?.HH.cells[c]?.brighter_pct,
      digits: 1,
      source: `${NZ}#stacks/${track}/pairs/${pair}/HH/cells/${c}/brighter_pct`,
      suffix: ' %',
    })
    return withBand
      ? { verdict, text: TC.radarBright[lang], joiner: ' / ', parts: [cell('corridor_A|built_up'), cell('band_A|built_up')] }
      : { verdict, text: TC.radarBrightAlone[lang], parts: [cell('corridor_A|built_up')] }
  }
  const out: Pass[] = []

  const timing = p.s2.pairs['event_timing_check']
  const s2event = p.s2.pairs['event']
  const scene = (d: string | undefined) => (d ? p.s2.scenes?.[d]?.datetime : undefined)
  const before = scene(timing?.to)
  if (timing && before) {
    out.push({
      key: 's2-before', sensor: 'Sentinel-2', short: 'S2', date: timing.to, at: ms(before),
      when: <>{localClock(ms(before))} · {TC.sameDay[lang]}</>,
      lines: [{
        verdict: 'before',
        text: TC.s2Before[lang],
        tail: `${dayMonth(timing.from)} → ${dayMonth(timing.to)})`,
        parts: [{ value: timing.cells['corridor_A|built_up']?.brightened_pct, digits: 1, source: 'analysis/s2-change.json#pairs/event_timing_check/cells/corridor_A|built_up/brightened_pct', suffix: ' %' }],
      }],
    })
  }
  out.push({
    key: 'nisar-092', sensor: 'NISAR 092D', short: '092D', date: stackDate(T092), at: tEvent + Number(win['h092']?.value ?? 0) * HOUR,
    when: after(win['h092'], 'hours', lang),
    lines: [coh(T092), { ...nisarBright(T092, 'unclear', true), text: TC.radarBrightRain[lang] }],
  })
  const after2 = scene(s2event?.to)
  if (s2event && after2) {
    out.push({
      key: 's2-after', sensor: 'Sentinel-2', short: 'S2', date: s2event.to, at: ms(after2),
      when: <>{localClock(ms(after2))}</>,
      lines: [{
        verdict: 'seen',
        text: TC.s2Bright[lang],
        joiner: ' / ',
        parts: [
          { value: p.zones.s2.event[KA]?.brightened_pct, digits: 1, source: `${SZ}#s2/event/${KA}/brightened_pct`, suffix: ' %' },
          { value: p.zones.s2.control[KA]?.brightened_pct, digits: 1, source: `${SZ}#s2/control/${KA}/brightened_pct`, suffix: ' %' },
        ],
      }],
    })
  }
  out.push({
    key: 's1', sensor: 'Sentinel-1', short: 'S1', date: p.s1.pairs['event']?.to ?? '', at: tEvent + Number(win['d_s1']?.value ?? 0) * 24 * HOUR,
    when: after(win['d_s1'], 'days', lang),
    lines: [{
      verdict: 'unseen',
      text: TC.radarBright[lang],
      joiner: ' / ',
      parts: (['corridor_A|built_up', 'band_A|built_up'] as const).map((c) => ({
        value: p.s1.pairs['event']?.VV.cells[c]?.brighter_pct, digits: 1, source: `analysis/s1-change.json#pairs/event/VV/cells/${c}/brighter_pct`, suffix: ' %',
      })),
    }],
  })
  out.push({
    key: 'nisar-156', sensor: 'NISAR 156A', short: '156A', date: stackDate(T156), at: tEvent + Number(win['d156']?.value ?? 0) * 24 * HOUR,
    when: after(win['d156'], 'days', lang),
    lines: [coh(T156), nisarBright(T156, 'unseen', true)],
  })
  return out.sort((a, b) => a.at - b.at)
}

export function Timeline(props: TimelineProps & { compact?: boolean }) {
  const lang = useLang()
  const { event, rain } = props
  const tEvent = ms(rain.event_time_utc)
  const t0 = ms(`${event.date}T00:00:00Z`) - LOCAL_H * HOUR // local midnight of the event day
  const t1 = t0 + DAYS * 24 * HOUR
  const half = Object.keys(rain.half_hourly_mm).sort().map((k) => ({ t: ms(k), mm: rain.half_hourly_mm[k]?.['A'] ?? 0 })).filter((h) => h.t >= t0 && h.t < t1)
  const list = passes(props, lang, tEvent).filter((p) => p.at >= t0 && p.at < t1)
  const planned = event.stacks.filter((s) => s.status === 'planned' && s.dates.some((d) => ms(`${d}T12:00:00Z`) >= t0 && ms(`${d}T00:00:00Z`) < t1))

  // geometry (viewBox units)
  const compact = props.compact ?? false
  const W = compact ? 760 : 1400
  const pad = { l: 56, r: 16 }
  const yTop = 28
  const yAxis = 210
  const yPass = 262
  const H = 300
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r)
  const max = Math.max(0.1, ...half.map((h) => h.mm))
  const y = (mm: number) => yAxis - (yAxis - yTop) * (mm / max)
  const bw = x(t0 + HALF) - x(t0)
  const first = half[0]?.t
  const last = half.length ? (half[half.length - 1]?.t ?? t0) + HALF : undefined
  const gaps: [number, number][] = first === undefined || last === undefined ? [[t0, t1]] : ([[t0, first], [last, t1]] as [number, number][]).filter(([a, b]) => b - a > HALF)
  const frac = (t: number) => Math.max(0, Math.min(1, (t - t0) / (t1 - t0)))

  // draw once when scrolled into view; calm or no observer → drawn from the start
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'still' | 'armed' | 'play'>('still')
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setState('armed')
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setState('play')
        io.disconnect()
      }
    }, { rootMargin: '0px 0px -30% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const days = Array.from({ length: DAYS }, (_, i) => t0 + i * 24 * HOUR)
  const ticks = [0, max / 2, max]
  return (
    <Wrap compact={compact} lang={lang}>
        <div ref={ref} className={`tl tl-${state}`}>
          <figure className="tl-figure glass">
            <figcaption>{TC.chart[lang]}</figcaption>
            <div className="tl-scroll">
              <svg viewBox={`0 0 ${W} ${H}`} className="tl-chart" role="img" aria-label={TC.chart[lang]}>
                <defs>
                  <pattern id="tl-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="10" className="tl-hatch-line" />
                  </pattern>
                </defs>
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="tl-grid" />
                    <text x={pad.l - 8} y={y(t) + 5} textAnchor="end" className="tl-axis">{formatNumber(t, 1, lang)}</text>
                  </g>
                ))}
                {days.map((d) => (
                  <g key={d}>
                    <line x1={x(d)} x2={x(d)} y1={yTop - 10} y2={H - 6} className="tl-day" />
                    <text x={x(d + 12 * HOUR)} y={yAxis + 24} textAnchor="middle" className="tl-axis tl-daylabel">{localDay(d + 12 * HOUR)}</text>
                  </g>
                ))}
                {gaps.map(([a, b]) => (
                  <g key={a} className="tl-gap">
                    <rect x={x(a)} y={yTop} width={x(b) - x(a)} height={yAxis - yTop} fill="url(#tl-hatch)" />
                    {x(b) - x(a) > 260 && (
                      <text x={(x(a) + x(b)) / 2} y={(yTop + yAxis) / 2} textAnchor="middle" className="tl-gap-label">{TC.noData[lang]}</text>
                    )}
                  </g>
                ))}
                {half.map((h) => (
                  <rect key={h.t} x={x(h.t) + 0.5} y={y(h.mm)} width={Math.max(bw - 1, 1)} height={yAxis - y(h.mm)}
                    className={h.t <= tEvent && tEvent < h.t + HALF ? 'tl-bar tl-bar-event' : 'tl-bar'}
                    style={{ ['--d' as string]: `${Math.round(frac(h.t) * SWEEP_MS)}ms` }}>
                    <title>{`${localDay(h.t)} ${localClock(h.t)}: ${formatNumber(h.mm, 2, lang)} ${TC.rainUnit[lang]}`}</title>
                  </rect>
                ))}
                <line x1={pad.l} x2={W - pad.r} y1={yAxis} y2={yAxis} className="tl-baseline" />
                <g className="tl-event" style={{ ['--d' as string]: `${Math.round(frac(tEvent) * SWEEP_MS)}ms` }}>
                  <line x1={x(tEvent)} x2={x(tEvent)} y1={yTop - 14} y2={H - 6} />
                  <text x={x(tEvent) + 8} y={yTop - 2} className="tl-event-label">{TC.event[lang]} {event.time_local ?? localClock(tEvent)}</text>
                </g>
                {list.map((p) => (
                  <g key={p.key} className={`tl-pass v-${p.lines[0]?.verdict ?? 'unseen'}`} style={{ ['--d' as string]: `${Math.round(frac(p.at) * SWEEP_MS)}ms` }}>
                    <line x1={x(p.at)} x2={x(p.at)} y1={yAxis} y2={yPass} className="tl-pass-stem" />
                    <circle cx={x(p.at)} cy={yPass} r={9} />
                    <text x={x(p.at)} y={yPass + 30} textAnchor="middle" className="tl-pass-label">{p.short}</text>
                  </g>
                ))}
              </svg>
            </div>
            <p className="tl-note">
              {half.length > 0 && first !== undefined && last !== undefined && (
                <>
                  {TC.coverage[lang]} <span className="mono">{localDay(first)} {localClock(first)}</span> {TC.to[lang]}{' '}
                  <span className="mono">{localDay(last)} {localClock(last)}</span> {TC.localTime[lang]}.{' '}
                </>
              )}
              {TC.cell[lang]}
            </p>
          </figure>
          <ol className="tl-passes">
            {list.map((p) => (
              <li key={p.key} className={`tl-card glass v-${p.lines[0]?.verdict ?? 'unseen'}`} style={{ ['--d' as string]: `${Math.round(frac(p.at) * SWEEP_MS) + 200}ms` }}>
                <p className="tl-card-when">
                  <span className="mono">{dayMonth(p.date)}</span> · {p.when}
                </p>
                <p className="tl-card-sensor">{p.sensor}</p>
                {p.lines.map((l, i) => (
                  <div key={i} className={`tl-line v-${l.verdict}`}>
                    <span className="tl-verdict">{TC.verdict[l.verdict][lang]}</span>
                    <p className="tl-value">
                      {l.parts.map((n, j) => (
                        <span key={j}>
                          {j > 0 && l.joiner}
                          <Num {...n} />
                        </span>
                      ))}
                    </p>
                    <p className="tl-what">{l.text}{l.tail ? ` ${l.tail}` : ''}</p>
                  </div>
                ))}
              </li>
            ))}
          </ol>
          {planned.length > 0 && (
            <p className="tl-note">
              {planned.map((s) => (
                <span key={s.id}>
                  {s.sensor} <span className="mono">{s.dates.map(dayMonth).join(', ')}</span> — {TC.notProcessed[lang]}.{' '}
                </span>
              ))}
            </p>
          )}
        </div>
    </Wrap>
  )
}

function Wrap({ compact, lang, children }: { compact: boolean; lang: Lang; children: ReactNode }) {
  if (compact) return <div className="dark tl-panel">{children}</div>
  return (
    <section id="timeline" className="screen dark tl-screen" aria-labelledby="timeline-title">
      <div className="screen-inner">
        <h2 id="timeline-title" className="screen-title">{TC.title[lang]}</h2>
        <p className="tl-lead">{TC.lead[lang]}</p>
        {children}
      </div>
    </section>
  )
}
