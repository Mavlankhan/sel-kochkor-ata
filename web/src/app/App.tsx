import { useEffect, useMemo } from 'react'
import type { EventDetail, Findings, S2Layers } from '../core/data/types'
import { useJson, type Loaded } from '../core/data/useJson'
import { LangContext, langFromUrl, type Lang } from '../core/i18n/lang'
import { Cards } from '../features/story/components/Cards'
import { Hero } from '../features/story/components/Hero'
import { COPY } from '../features/story/copy'
import type {
  ExposureJson,
  NisarZonesJson,
  RainJson,
  S1Json,
  S2ChangeJson,
  SettlementZonesJson,
  TerrainJson,
} from '../features/story/screens/analysisTypes'
import { ExposureScreen } from '../features/story/screens/ExposureScreen'
import { LimitsScreen } from '../features/story/screens/LimitsScreen'
import { RainScreen } from '../features/story/screens/RainScreen'
import { SC } from '../features/story/screensCopy'
import { SeenScreen } from '../features/story/screens/SeenScreen'
import { SourcesScreen } from '../features/story/screens/SourcesScreen'
import { TerrainScreen } from '../features/story/screens/TerrainScreen'
import { UnseenScreen } from '../features/story/screens/UnseenScreen'
import '../features/story/screens/screens.css'

interface Config {
  terrain: { corridor_buffer_m: number }
}

const NAV = ['terrain', 'rain', 'seen', 'unseen', 'exposure', 'sources', 'field', 'limits'] as const

/** All loaded, or the first error, or still loading. */
function all<T extends Record<string, Loaded<unknown>>>(items: T): { [K in keyof T]: T[K] extends Loaded<infer D> ? D : never } | string | null {
  const values = Object.values(items)
  const failed = values.find((x) => x.state === 'error')
  if (failed && failed.state === 'error') return failed.message
  if (values.some((x) => x.state !== 'ready')) return null
  return Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.state === 'ready' ? v.data : null])) as never
}

export function App() {
  const lang: Lang = useMemo(() => langFromUrl(), [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const data = all({
    event: useJson<EventDetail>('event.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    layers: useJson<S2Layers>('layers/s2/index.json'),
    config: useJson<Config>('analysis/config.json'),
    terrain: useJson<TerrainJson>('analysis/terrain.json'),
    rain: useJson<RainJson>('analysis/rain.json'),
    zones: useJson<SettlementZonesJson>('analysis/settlement-zones.json'),
    nisar: useJson<NisarZonesJson>('analysis/nisar-zones.json'),
    s1: useJson<S1Json>('analysis/s1-change.json'),
    s2: useJson<S2ChangeJson>('analysis/s2-change.json'),
    exposure: useJson<ExposureJson>('analysis/exposure-zones.json'),
  })
  const other = lang === 'ru' ? '?lang=en' : '?'
  const suffix = lang === 'en' ? '?lang=en' : ''
  return (
    <LangContext.Provider value={lang}>
      <header className="topbar">
        <a className="brand" href={lang === 'en' ? '?lang=en' : '?'}>
          {COPY.brand[lang]}
        </a>
        <a className="lang" href={other} hrefLang={lang === 'ru' ? 'en' : 'ru'}>
          {COPY.langSwitch[lang]}
        </a>
      </header>
      <nav className="secnav" aria-label={lang === 'ru' ? 'Разделы' : 'Sections'}>
        {NAV.map((id) => (
          <a key={id} href={`${suffix}#${id}`}>
            {SC.nav[id][lang]}
          </a>
        ))}
      </nav>
      <main>
        {typeof data === 'string' ? (
          <p className="status" role="alert">
            {COPY.loadError[lang]}: {data}
          </p>
        ) : data === null ? (
          <p className="status">{COPY.loading[lang]}</p>
        ) : (
          <>
            <Hero event={data.event} findings={data.findings} layers={data.layers} bufferM={data.config.terrain.corridor_buffer_m} />
            <Cards event={data.event} findings={data.findings} />
            <TerrainScreen terrain={data.terrain} event={data.event} />
            <RainScreen rain={data.rain} findings={data.findings} />
            <SeenScreen event={data.event} findings={data.findings} layers={data.layers} zones={data.zones} />
            <UnseenScreen findings={data.findings} />
            <ExposureScreen exposure={data.exposure} event={data.event} />
            <SourcesScreen zones={data.zones} nisar={data.nisar} s1={data.s1} s2={data.s2} findings={data.findings} />
            <LimitsScreen findings={data.findings} />
          </>
        )}
      </main>
    </LangContext.Provider>
  )
}
