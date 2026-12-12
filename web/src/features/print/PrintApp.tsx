import { all } from '../../core/data/all'
import type { EventDetail, Findings } from '../../core/data/types'
import { useJson } from '../../core/data/useJson'
import type { NisarZonesJson, RainJson, S1Json, S2ChangeJson, SettlementZonesJson } from '../story/screens/analysisTypes'
import { NotesView } from './Notes'
import type { FiguresJson } from './printTypes'
import { ReportView } from './Report'
import { SlideView } from './Slides'
import { SLIDES, type SlideId } from './slideIds'
import { usePrivate } from './usePrivate'

/** ?view=report | notes | slide&n=<id>; add &private=1 for the official-use versions. */
export function PrintApp({ view }: { view: string }) {
  const priv = usePrivate()
  const data = all({
    event: useJson<EventDetail>('event.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    figures: useJson<FiguresJson>('figures/index.json'),
    rain: useJson<RainJson>('analysis/rain.json'),
    zones: useJson<SettlementZonesJson>('analysis/settlement-zones.json'),
    nisar: useJson<NisarZonesJson>('analysis/nisar-zones.json'),
    s1: useJson<S1Json>('analysis/s1-change.json'),
    s2: useJson<S2ChangeJson>('analysis/s2-change.json'),
  })
  if (typeof data === 'string') return <p className="status" role="alert">{data}</p>
  if (data === null) return <p className="status">…</p>
  if (view === 'report') return <ReportView event={data.event} findings={data.findings} figures={data.figures} priv={priv} />
  if (view === 'notes') return <NotesView findings={data.findings} priv={priv} />
  const n = new URLSearchParams(window.location.search).get('n') ?? 'title'
  const id = (SLIDES as readonly string[]).includes(n) ? (n as SlideId) : 'title'
  return <SlideView id={id} {...data} />
}
