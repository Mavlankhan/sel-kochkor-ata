import { useEffect } from 'react'
import type { EventDetail, Findings, S2Layers } from '../core/data/types'
import { all } from '../core/data/all'
import { ErrorBoundary } from '../core/ui/ErrorBoundary'
import { useJson } from '../core/data/useJson'
import { LangContext, langFromUrl, type Lang } from '../core/i18n/lang'
import { Cards } from '../features/story/components/Cards'
import { Hero3D } from '../features/hero3d/Hero3D'
import type { FalseCorridors, Terrain3d } from '../features/hero3d/types'
import { Timeline } from '../features/timeline/Timeline'
import { PrintApp } from '../features/print/PrintApp'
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

const NAV = ['timeline', 'terrain', 'rain', 'seen', 'unseen', 'exposure', 'sources', 'field', 'limits'] as const

const PRINT_VIEWS = ['report', 'notes', 'slide']

export function App() {
  const view = new URLSearchParams(window.location.search).get('view') ?? ''
  const lang: Lang = langFromUrl()
  if (PRINT_VIEWS.includes(view)) {
    return (
      <LangContext.Provider value={lang}>
        <PrintApp view={view} />
      </LangContext.Provider>
    )
  }
  return <Site lang={lang} />
}

function Site({ lang }: { lang: Lang }) {
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const data = all({
    event: useJson<EventDetail>('event.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    layers: useJson<S2Layers>('layers/s2/index.json'),
    terrain: useJson<TerrainJson>('analysis/terrain.json'),
    rain: useJson<RainJson>('analysis/rain.json'),
    zones: useJson<SettlementZonesJson>('analysis/settlement-zones.json'),
    nisar: useJson<NisarZonesJson>('analysis/nisar-zones.json'),
    s1: useJson<S1Json>('analysis/s1-change.json'),
    s2: useJson<S2ChangeJson>('analysis/s2-change.json'),
    exposure: useJson<ExposureJson>('analysis/exposure-zones.json'),
    terrain3d: useJson<Terrain3d>('layers/terrain3d/index.json'),
    falseCorridors: useJson<FalseCorridors>('analysis/false-corridors.json'),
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
            <ErrorBoundary label="Hero3D">
              <Hero3D event={data.event} findings={data.findings} layers={data.layers} terrain={data.terrain3d} shade={data.terrain.hillshade} falseCorridors={data.falseCorridors} />
            </ErrorBoundary>
            <ErrorBoundary label="Cards">
              <Cards event={data.event} findings={data.findings} />
            </ErrorBoundary>
            <ErrorBoundary label="Timeline">
              <Timeline event={data.event} rain={data.rain} findings={data.findings} zones={data.zones} nisar={data.nisar} s1={data.s1} s2={data.s2} />
            </ErrorBoundary>
            <ErrorBoundary label="TerrainScreen">
              <TerrainScreen terrain={data.terrain} />
            </ErrorBoundary>
            <ErrorBoundary label="RainScreen">
              <RainScreen rain={data.rain} findings={data.findings} />
            </ErrorBoundary>
            <ErrorBoundary label="SeenScreen">
              <SeenScreen event={data.event} findings={data.findings} layers={data.layers} zones={data.zones} />
            </ErrorBoundary>
            <ErrorBoundary label="UnseenScreen">
              <UnseenScreen findings={data.findings} />
            </ErrorBoundary>
            <ErrorBoundary label="ExposureScreen">
              <ExposureScreen exposure={data.exposure} event={data.event} />
            </ErrorBoundary>
            <ErrorBoundary label="SourcesScreen">
              <SourcesScreen zones={data.zones} nisar={data.nisar} s1={data.s1} s2={data.s2} findings={data.findings} />
            </ErrorBoundary>
            <ErrorBoundary label="LimitsScreen">
              <LimitsScreen findings={data.findings} />
            </ErrorBoundary>
          </>
        )}
      </main>
    </LangContext.Provider>
  )
}
