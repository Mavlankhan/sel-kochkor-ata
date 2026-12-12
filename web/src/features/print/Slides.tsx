import type { ReactNode } from 'react'
import type { EventDetail, Findings } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { formatDate, formatNumber } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import { Template } from '../story/components/Template'
import { COPY } from '../story/copy'
import { findingOf } from '../story/findings'
import type { RainJson } from '../story/screens/analysisTypes'
import { Bars } from '../story/screens/Bars'
import { Matrix, type MatrixProps } from '../story/screens/SourcesScreen'
import { PC } from './printCopy'
import type { FiguresJson } from './printTypes'
import type { SlideId } from './slideIds'
import './print.css'


function Slide({ title, source, children }: { title: string; source: string; children: ReactNode }) {
  const lang = useLang()
  return (
    <section className="slide">
      <header className="slide-head">
        <h1>{title}</h1>
        <span className="slide-brand">{COPY.brand[lang]}</span>
      </header>
      <div className="slide-body">{children}</div>
      <footer className="slide-foot">
        {PC.slideSource[lang]}: {source}
      </footer>
    </section>
  )
}

interface Props extends MatrixProps {
  id: SlideId
  event: EventDetail
  findings: Findings
  figures: FiguresJson
  rain: RainJson
}

export function SlideView(p: Props) {
  const lang = useLang()
  const f = p.figures.figures
  const d = (iso?: string) => (iso ? formatDate(iso, lang) : '')
  const pub = p.event.reports.find((r) => r.public && r.figures.length > 0)
  const sai = findingOf(p.findings, 'sai_a')
  // "Sentinel-2 11.07 → 16.07 · NISAR 092 D 02.07 → 14.07 · …" from event.json stacks
  const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`
  const pairDates = p.event.stacks
    .filter((s) => s.event_pair && ['radar-l', 'radar-c', 'optical'].includes(s.role))
    .map((s) => `${s.sensor}${s.track ? ` ${s.track.split(',')[0]}` : ''} ${short(s.event_pair![0])} → ${short(s.event_pair![1])}`)
    .join(' · ')
  switch (p.id) {
    case 'title': {
      const yards = pub?.figures.find((x) => x.key === 'yards_flooded')
      const inside = pub?.figures.find((x) => x.key === 'houses_water_inside')
      return (
        <Slide title={PC.title[lang]} source={`${pub?.label[lang] ?? ''} · ${PC.author[lang]}`}>
          <div className="s-title">
            <p className="s-thesis">{COPY.heroTitle[lang]}</p>
            <p className="s-mchs">
              <b>{formatNumber(yards?.value ?? 0, 0, lang)}</b> {yards?.label[lang]} · <b>{formatNumber(inside?.value ?? 0, 0, lang)}</b> {inside?.label[lang]}
            </p>
            <p className="s-small">{PC.notOfficial[lang]}</p>
          </div>
        </Slide>
      )
    }
    case 's2':
      return (
        <Slide title={PC.slideS2[lang]} source={`${f['s2-before']?.source} · ${f['s2-after']?.source}`}>
          <div className="s-pair">
            {(['s2-before', 's2-after'] as const).map((k) => (
              <figure key={k}>
                <img src={dataUrl(f[k]?.file ?? '')} alt="" />
                <figcaption>
                  {k === 's2-before' ? PC.before[lang] : PC.after[lang]} · {d(f[k]?.date)}
                </figcaption>
              </figure>
            ))}
            <div className="s-side">
              <p>
                <Template text={COPY.seenShort} values={sai.values} />
              </p>
              <p className="s-small">{PC.overlays[lang]}</p>
            </div>
          </div>
        </Slide>
      )
    case 'coherence': {
      const win = findingOf(p.findings, 'window')
      return (
        <Slide title={PC.slideCoh[lang]} source={`${f['coherence']?.source} · ${d(f['coherence']?.from)} → ${d(f['coherence']?.to)}`}>
          <div className="s-pair one">
            <figure>
              <img src={dataUrl(f['coherence']?.file ?? '')} alt="" />
              <figcaption>
                {PC.cohCaption[lang]} · {d(f['coherence']?.from)} → {d(f['coherence']?.to)}
              </figcaption>
            </figure>
            <div className="s-side">
              <p>
                <Template text={sai} values={sai.values} />
              </p>
              <p className="s-small">
                <Template text={win} values={win.values} />
              </p>
            </div>
          </div>
        </Slide>
      )
    }
    case 'rain': {
      const day = p.rain.event_time_utc.slice(0, 10)
      const half = Object.keys(p.rain.half_hourly_mm).sort().filter((t) => t.startsWith(day))
      const local = (t: string) => {
        const x = new Date(t)
        x.setUTCHours(x.getUTCHours() + 6)
        return x.toISOString().slice(11, 16)
      }
      const idx = half.findIndex((t) => t.slice(11, 16) === p.rain.event_time_utc.slice(11, 16))
      const rf = findingOf(p.findings, 'rain')
      return (
        <Slide title={PC.slideRain[lang]} source={`GPM IMERG Late V07 (NASA GES DISC) · ${d(day)}`}>
          <div className="s-chart">
            <Bars values={half.map((t) => p.rain.half_hourly_mm[t]?.['A'] ?? 0)} labels={half.map(local)} marker={idx >= 0 ? idx : undefined} unit="mm" label={PC.slideRain[lang]} />
            <p>
              <Template text={rf} values={rf.values} />
            </p>
          </div>
        </Slide>
      )
    }
    case 'matrix':
      return (
        <Slide title={PC.slideMatrix[lang]} source={`${pairDates} · Sentinel-2 L2A (ESA), NISAR P05023 (NASA/ISRO, ASF), OPERA RTC-S1 (NASA JPL, ASF)`}>
          <div className="s-matrix">
            <Matrix zones={p.zones} nisar={p.nisar} s1={p.s1} s2={p.s2} findings={p.findings} />
          </div>
        </Slide>
      )
    case 'unseen':
      return (
        <Slide title={PC.slideNotSeen[lang]} source={`${pairDates} · Sentinel-2 L2A (ESA), NISAR (NASA/ISRO, ASF), OPERA RTC-S1 (NASA JPL, ASF) · ${pub?.label[lang] ?? ''}`}>
          <div className="s-list">
            {(['unseen', 'kurulush', 'window'] as const).map((id) => {
              const x = findingOf(p.findings, id)
              return (
                <p key={id} className={`s-item s-${id}`}>
                  <Template text={x} values={x.values} />
                </p>
              )
            })}
          </div>
        </Slide>
      )
  }
}
