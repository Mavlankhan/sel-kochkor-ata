import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Corners, EventDetail, Findings, S2Layers } from '../../core/data/types'
import { all } from '../../core/data/all'
import { useJson } from '../../core/data/useJson'
import { formatDate, formatNumber, formatValue } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import type { FalseCorridors, Terrain3d } from '../hero3d/types'
import { HC } from '../hero3d/heroCopy'
import { COPY } from '../story/copy'
import { Template } from '../story/components/Template'
import { findingOf, valuesOf } from '../story/findings'
import type { ExposureJson, NisarZonesJson, RainJson, S1Json, S2ChangeJson, SettlementZonesJson, TerrainJson } from '../story/screens/analysisTypes'
import { Matrix } from '../story/screens/SourcesScreen'
import { Timeline } from '../timeline/Timeline'
import { AC } from './analysisCopy'
import { AnalysisMap, type Chips, type MapData, type Track } from './AnalysisMap'
import { Downloads } from './Downloads'
import '../../core/theme/dark.css'
import '../story/screens/screens.css'
import './analysis.css'

const T092 = 'kochkor-ata-nisar-092d' as const
const T156 = 'kochkor-ata-nisar-156a' as const
const TABS = ['summary', 'rain', 'matrix', 'unseen', 'field', 'download'] as const
type Tab = (typeof TABS)[number]
const FALL_MS = 3000 // the 100 copies appear one after another in this long

interface Site { corners: Corners; event_story: { layers: { id: string; frames: { file: string; from?: string; to?: string }[] }[] } }

export interface FalseCorridorsFull extends FalseCorridors {
  stacks: Record<string, FalseCorridors['stacks'][string] & { positions?: { east_m: number; north_m: number; drop: number }[] }>
}

export function AnalysisPage({ onMenu }: { onMenu: () => void }) {
  const lang = useLang()
  const data = all({
    event: useJson<EventDetail>('event.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    layers: useJson<S2Layers>('layers/s2/index.json'),
    terrain: useJson<TerrainJson>('analysis/terrain.json'),
    terrain3d: useJson<Terrain3d>('layers/terrain3d/index.json'),
    rain: useJson<RainJson>('analysis/rain.json'),
    zones: useJson<SettlementZonesJson>('analysis/settlement-zones.json'),
    nisar: useJson<NisarZonesJson>('analysis/nisar-zones.json'),
    s1: useJson<S1Json>('analysis/s1-change.json'),
    s2: useJson<S2ChangeJson>('analysis/s2-change.json'),
    exposure: useJson<ExposureJson>('analysis/exposure-zones.json'),
    falseCorridors: useJson<FalseCorridorsFull>('analysis/false-corridors.json'),
    site092: useJson<Site>(`sites/${T092}.json`),
    site156: useJson<Site>(`sites/${T156}.json`),
  })
  if (typeof data === 'string') return <p className="an-status" role="alert">{COPY.loadError[lang]}: {data}</p>
  if (data === null) return <p className="an-status">{COPY.loading[lang]}</p>
  return <Analysis data={data} onMenu={onMenu} />
}

interface Data {
  event: EventDetail
  findings: Findings
  layers: S2Layers
  terrain: TerrainJson
  terrain3d: Terrain3d
  rain: RainJson
  zones: SettlementZonesJson
  nisar: NisarZonesJson
  s1: S1Json
  s2: S2ChangeJson
  exposure: ExposureJson
  falseCorridors: FalseCorridorsFull
  site092: Site
  site156: Site
}
export type { Data as AnalysisData }

/** The coherence-drop image of a track's event pair (pipeline.export_static). */
function coherenceOf(site: Site, track: Track) {
  const f = site.event_story.layers.find((l) => l.id === 'coherence_change')?.frames[0]
  return { file: `sites/${track}/${f?.file ?? ''}`, corners: site.corners, from: f?.from ?? '', to: f?.to ?? '' }
}

function Analysis({ data, onMenu }: { data: Data; onMenu: () => void }) {
  const lang = useLang()
  const [date, setDate] = useState<'before' | 'after'>('after')
  // coming from the landing's dive: start in 3D, the camera flies in to Kochkor-Ata
  const [arrive] = useState(() => {
    try {
      const v = sessionStorage.getItem('sel-dive') === '1'
      sessionStorage.removeItem('sel-dive')
      return v
    } catch {
      return false
    }
  })
  const [chips, setChips] = useState<Chips>({ mask: true, coherence: false, channels: true, corridors: false, buildings: false, terrain: arrive, compare: false, falses: false })
  const [track, setTrack] = useState<Track>(T092)
  const [tab, setTab] = useState<Tab>('summary')
  const [falseShown, setFalseShown] = useState(0)
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])
  const toggle = (k: keyof Chips) => setChips((c) => ({ ...c, [k]: !c[k] }))

  // the 100 copies appear one after another when the layer is switched on (or all at once)
  useEffect(() => {
    if (!chips.falses || calm) return
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(100, Math.round(((now - t0) / FALL_MS) * 100))
      setFalseShown(k)
      if (k < 100) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [chips.falses, track, calm])

  const s2l = data.layers.layers['brightened_built_up']
  const mapData: MapData = {
    layers: data.layers,
    terrain3d: data.terrain3d,
    terrain: data.terrain,
    zones: data.zones,
    exposure: data.exposure,
    coherence: {
      [T092]: coherenceOf(data.site092, T092),
      [T156]: coherenceOf(data.site156, T156),
    },
    falseObserved: {
      [T092]: data.falseCorridors.stacks[T092]?.observed_drop ?? NaN,
      [T156]: data.falseCorridors.stacks[T156]?.observed_drop ?? NaN,
    },
  }
  const nShown = calm ? 100 : falseShown
  const fcPositions = data.falseCorridors.stacks[track]?.positions ?? []
  const shown = fcPositions.slice(0, nShown)
  const asLow = shown.filter((p) => p.drop <= (data.falseCorridors.stacks[track]?.observed_drop ?? -Infinity)).length

  const chip = (k: keyof Chips, key?: string) => (
    <button type="button" className={`an-chip${chips[k] ? ' is-on' : ''}`} aria-pressed={chips[k]} onClick={() => toggle(k)} disabled={k === 'compare' && chips.terrain}>
      {key && <i className={`an-key an-key--${key}`} aria-hidden="true" />} {AC.chips[k][lang]}
    </button>
  )
  return (
    <div className="an-app dark">
      <header className="an-header">
        <div className="an-header-main">
          <button type="button" className="an-back" onClick={onMenu}>
            ← {AC.menu[lang]}
          </button>
          <h1>
            {AC.title[lang]}, <span className="an-date">{formatDate(data.event.date, lang)}</span>
          </h1>
        </div>
        <div className="an-header-side">
          <LangSwitch />
          <span className="an-badge" title={AC.versionTitle[lang]}>
            {AC.version[lang]} <span className="mono">{__DATA_VERSION__}</span>
          </span>
        </div>
      </header>

      <main className="an-main">
        <div className="an-mapcol">
          <div className="an-controls" role="toolbar" aria-label={AC.layers[lang]}>
            <div className="an-seg" role="radiogroup" aria-label={AC.date[lang]}>
              {(['before', 'after'] as const).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={date === d} className={date === d ? 'is-on' : ''} onClick={() => setDate(d)}>
                  {AC[d][lang]} · <span className="mono">{dm(d === 'before' ? s2l?.from ?? '' : s2l?.to ?? '')}</span>
                </button>
              ))}
            </div>
            <div className="an-chips">
              {chip('mask', 'mask')}
              {chip('coherence', 'coh')}
              {(chips.coherence || chips.falses) && (
                <div className="an-seg an-seg--small" role="radiogroup" aria-label={AC.track[lang]}>
                  {([T092, T156] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={track === t} className={track === t ? 'is-on' : ''} onClick={() => setTrack(t)}>
                      {t.slice(-4).toUpperCase()}
                    </button>
                  ))}
                </div>
              )}
              {chip('channels', 'channel')}
              {chip('corridors', 'corridor')}
              {chip('buildings', 'building')}
              {chip('terrain')}
              {chip('compare')}
              {chip('falses', 'false')}
            </div>
          </div>
          <div className="an-mapbox">
            <AnalysisMap data={mapData} date={date} chips={chips} track={track} falseShown={nShown} arrive={arrive} />
            {chips.falses && (
              <div className="an-counter" aria-live="polite">
                <span className="an-counter-n mono">
                  {formatNumber(asLow, 0, lang)} {AC.of[lang]} {formatNumber(shown.length, 0, lang)}
                </span>
                <span>
                  {AC.falseCounter[lang]} · {track.slice(-4).toUpperCase()}
                </span>
              </div>
            )}
            <Legend chips={chips} track={track} coh={mapData.coherence[track]} />
          </div>
          <p className="an-hint">{AC.hint[lang]}</p>
        </div>

        <aside className="an-side">
          <div className="an-tabs" role="tablist" aria-label={AC.tabsLabel[lang]}>
            {TABS.map((t) => (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`pane-${t}`} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
                {AC.tabs[t][lang]}
              </button>
            ))}
          </div>
          <section className="an-pane" role="tabpanel" id={`pane-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === 'summary' && <Summary data={data} />}
            {tab === 'rain' && (
              <>
                <p className="an-text">
                  <Template text={findingOf(data.findings, 'rain')} values={valuesOf(data.findings, 'rain')} />
                </p>
                <Timeline compact event={data.event} rain={data.rain} findings={data.findings} zones={data.zones} nisar={data.nisar} s1={data.s1} s2={data.s2} />
              </>
            )}
            {tab === 'matrix' && (
              <div className="an-matrix">
                <Matrix zones={data.zones} nisar={data.nisar} s1={data.s1} s2={data.s2} findings={data.findings} />
                <p className="an-text">
                  <Template text={findingOf(data.findings, 'window')} values={valuesOf(data.findings, 'window')} />
                </p>
              </div>
            )}
            {tab === 'unseen' && (
              <Blocks findings={data.findings} ids={['kurulush', 'unseen']} />
            )}
            {tab === 'field' && (
              <>
                <h2 className="an-h2">{AC.questions[lang]}</h2>
                <Blocks findings={data.findings} ids={data.findings.questions.map((q) => q.id)} list />
                <h2 className="an-h2">{AC.limits[lang]}</h2>
                <Blocks findings={data.findings} ids={data.findings.limits.map((q) => q.id)} list />
              </>
            )}
            {tab === 'download' && <Downloads data={data} />}
          </section>
        </aside>
      </main>
    </div>
  )
}

const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`

function LangSwitch() {
  const lang = useLang()
  const href = (l: 'ru' | 'en') => {
    const q = new URLSearchParams(window.location.search)
    if (l === 'en') q.set('lang', 'en')
    else q.delete('lang')
    const s = q.toString()
    return `${s ? `?${s}` : '?'}${window.location.hash}`
  }
  return (
    <span className="an-lang">
      <a href={href('ru')} className={lang === 'ru' ? 'is-on' : ''} hrefLang="ru">RU</a>
      <a href={href('en')} className={lang === 'en' ? 'is-on' : ''} hrefLang="en">EN</a>
    </span>
  )
}

function Blocks({ findings, ids, list }: { findings: Findings; ids: string[]; list?: boolean }) {
  const items = ids.map((id) => (
    <Item key={id}>
      <Template text={findingOf(findings, id)} values={valuesOf(findings, id)} />
    </Item>
  ))
  return list ? <ol className="an-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ol> : <div className="an-blocks">{items}</div>
}
function Item({ children }: { children: ReactNode }) {
  return <p className="an-text">{children}</p>
}

function Summary({ data }: { data: Data }) {
  const lang = useLang()
  const sai = valuesOf(data.findings, 'sai_a')
  const pub = data.event.reports.find((r) => r.public && r.figures.length > 0)
  const yards = pub?.figures.find((f) => f.key === 'yards_flooded')
  const inside = pub?.figures.find((f) => f.key === 'houses_water_inside')
  const fc = data.falseCorridors.stacks
  const v = (k: string) => (sai[k] ? formatValue(sai[k]!, lang) : '—')
  return (
    <>
      <div className="an-stats">
        {yards && inside && (
          <Stat value={<>{formatNumber(yards.value, 0, lang)} / {formatNumber(inside.value, 0, lang)}</>} label={`${HC.kpiYards[lang]} / ${HC.kpiInside[lang]} — ${pub?.label[lang] ?? ''}`} />
        )}
        <Stat signal value={<>{v('s2_event')}&nbsp;%</>} label={<>{HC.kpiS2[lang]} {v('s2_control')}&nbsp;%</>} />
        <Stat value={formatNumber(fc[T092]?.observed_drop ?? NaN, 2, lang)} label={HC.kpiCoh[lang]} />
        <Stat value={<>{v('fc092')} {HC.and[lang]} {v('fc156')} <small>{HC.of100[lang]}</small></>} label={HC.kpiFalse[lang]} />
      </div>
      <p className="an-text">
        <Template text={findingOf(data.findings, 'sai_a')} values={sai} />
      </p>
    </>
  )
}

function Stat({ value, label, signal }: { value: ReactNode; label: ReactNode; signal?: boolean }) {
  return (
    <div className={`an-stat${signal ? ' an-stat--signal' : ''}`}>
      <div className="an-stat-v">{value}</div>
      <div className="an-stat-l">{label}</div>
    </div>
  )
}

function Legend({ chips, track, coh }: { chips: Chips; track: Track; coh: { from: string; to: string } }) {
  const lang = useLang()
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (ref.current && window.innerWidth < 760) ref.current.open = false // folded on phones
  }, [])
  const row = (on: boolean, key: string, text: ReactNode) => on && (
    <div className="an-legend-row">
      <i className={`an-key an-key--${key}`} aria-hidden="true" /> <span>{text}</span>
    </div>
  )
  return (
    <details className="an-legend" open ref={ref}>
      <summary>{AC.legend[lang]}</summary>
      {row(chips.mask, 'mask', AC.lg.mask[lang])}
      {row(chips.coherence, 'coh', <>{AC.lg.coherence[lang]} · {track.slice(-4).toUpperCase()} <span className="mono">{dm(coh.from)} → {dm(coh.to)}</span></>)}
      {row(chips.channels, 'channel', AC.lg.channels[lang])}
      {row(chips.corridors, 'corridor', AC.lg.corridors[lang])}
      {row(chips.buildings, 'building', AC.lg.buildings[lang])}
      {row(chips.falses, 'false', AC.lg.falses[lang])}
    </details>
  )
}
