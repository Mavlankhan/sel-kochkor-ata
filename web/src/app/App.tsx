import { useEffect, useMemo } from 'react'
import type { EventDetail, Findings, S2Layers } from '../core/data/types'
import { useJson } from '../core/data/useJson'
import { LangContext, langFromUrl, type Lang } from '../core/i18n/lang'
import { COPY } from '../features/story/copy'
import { Cards } from '../features/story/components/Cards'
import { Hero } from '../features/story/components/Hero'

interface Config {
  terrain: { corridor_buffer_m: number }
}

export function App() {
  const lang: Lang = useMemo(() => langFromUrl(), [])
  const event = useJson<EventDetail>('event.json')
  const findings = useJson<Findings>('analysis/findings.json')
  const layers = useJson<S2Layers>('layers/s2/index.json')
  const config = useJson<Config>('analysis/config.json')
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const other = lang === 'ru' ? '?lang=en' : '?'
  const all = [event, findings, layers, config]
  const failed = all.find((x) => x.state === 'error')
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
      <main>
        {failed && failed.state === 'error' ? (
          <p className="status" role="alert">
            {COPY.loadError[lang]}: {failed.message}
          </p>
        ) : event.state === 'ready' && findings.state === 'ready' && layers.state === 'ready' && config.state === 'ready' ? (
          <>
            <Hero event={event.data} findings={findings.data} layers={layers.data} bufferM={config.data.terrain.corridor_buffer_m} />
            <Cards event={event.data} findings={findings.data} />
          </>
        ) : (
          <p className="status">{COPY.loading[lang]}</p>
        )}
      </main>
    </LangContext.Provider>
  )
}
