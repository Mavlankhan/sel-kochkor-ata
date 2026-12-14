import { lazy, Suspense, useEffect, useState } from 'react'
import type { EventDetail, Findings } from '../core/data/types'
import { all } from '../core/data/all'
import { ErrorBoundary } from '../core/ui/ErrorBoundary'
import { useJson } from '../core/data/useJson'
import { LangContext, langFromUrl, useLang, type Lang } from '../core/i18n/lang'
import type { FalseCorridors } from '../features/hero3d/types'
import { PrintApp } from '../features/print/PrintApp'
import { LandingIllustration, type LandingIndex } from '../features/landing3d/LandingIllustration'

// the analysis screen (MapLibre, tables) is its own chunk
const HowPage = lazy(() => import('../features/how/HowPage').then((m) => ({ default: m.HowPage })))
const AnalysisPage = lazy(() => import('../features/analysis/AnalysisPage').then((m) => ({ default: m.AnalysisPage })))
import { COPY } from '../features/story/copy'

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

type Route = '' | 'analysis' | 'how'
const readRoute = (): Route => {
  const r = window.location.hash.replace(/^#\/?/, '')
  return r === 'analysis' || r === 'how' ? r : ''
}

function Site({ lang }: { lang: Lang }) {
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const [route, setRoute] = useState<Route>(readRoute)
  useEffect(() => {
    const on = () => setRoute(readRoute())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = (r: Route, dive?: boolean) => {
    // the analysis opens with the camera flying in when we come from the landing's dive
    try {
      if (dive) sessionStorage.setItem('sel-dive', '1')
    } catch {
      /* storage may be blocked: the analysis simply opens without the fly-in */
    }
    window.location.hash = `#/${r}`
    window.scrollTo(0, 0)
  }
  return (
    <LangContext.Provider value={lang}>
      {route === 'analysis' ? (
        <ErrorBoundary label="Analysis">
          <Suspense fallback={<p className="status site-main">{COPY.loading[lang]}</p>}>
            <AnalysisPage onMenu={() => go('')} />
          </Suspense>
        </ErrorBoundary>
      ) : route === 'how' ? (
        <ErrorBoundary label="How">
          <Suspense fallback={<p className="status site-main">{COPY.loading[lang]}</p>}>
            <HowPage onBack={() => go('')} onOpen={() => go('analysis')} />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          <TopBar lang={lang} />
          <main className="site-main">
            <ErrorBoundary label="Landing">
              <LandingData go={go} />
            </ErrorBoundary>
          </main>
        </>
      )}
    </LangContext.Provider>
  )
}

function TopBar({ lang }: { lang: Lang }) {
  return (
    <header className="topbar">
      <a className="brand" href={lang === 'en' ? '?lang=en' : '?'}>
        {COPY.brand[lang]}
      </a>
      <LangLink lang={lang} />
    </header>
  )
}

function LandingData({ go }: { go: (r: Route, dive?: boolean) => void }) {
  const lang = useLang()
  const data = all({
    event: useJson<EventDetail>('event.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    falseCorridors: useJson<FalseCorridors>('analysis/false-corridors.json'),
    landing: useJson<LandingIndex>('layers/landing/index.json'),
  })
  if (typeof data === 'string')
    return (
      <p className="status" role="alert">
        {COPY.loadError[lang]}: {data}
      </p>
    )
  if (data === null) return <p className="status">{COPY.loading[lang]}</p>
  return <LandingIllustration event={data.event} findings={data.findings} falseCorridors={data.falseCorridors} index={data.landing} go={go} />
}

/** The other language, keeping the section (#/…) and the camera choice (?cam=). */
function LangLink({ lang }: { lang: Lang }) {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const q = new URLSearchParams(window.location.search)
  if (lang === 'ru') q.set('lang', 'en')
  else q.delete('lang')
  const search = q.toString()
  return (
    <a className="lang" href={`?${search}${hash}`} hrefLang={lang === 'ru' ? 'en' : 'ru'}>
      {COPY.langSwitch[lang]}
    </a>
  )
}
