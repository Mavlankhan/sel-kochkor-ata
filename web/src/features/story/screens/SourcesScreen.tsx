import type { Findings } from '../../../core/data/types'
import { formatValue } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { valuesOf } from '../findings'
import { SC } from '../screensCopy'
import type { NisarZonesJson, S1Json, S2ChangeJson, SettlementZonesJson } from './analysisTypes'
import { Num } from './Num'
import { Section } from './Section'

type Verdict = 'seen' | 'unclear' | 'unseen'
interface CellSpec {
  verdict: Verdict
  parts: { value: number | null | undefined; digits: number; source: string; suffix?: string }[]
  joiner?: string
}

const T092 = 'kochkor-ata-nisar-092d'
const T156 = 'kochkor-ata-nisar-156a'
const SZ = 'analysis/settlement-zones.json'
const NZ = 'analysis/nisar-zones.json'

/** Who saw what. Numbers come from data/web/; the verdict of each cell repeats the conclusion
 * drawn in the sections above (sai A seen, Kurulush unclear, Boston and sai D not seen). */
export interface MatrixProps { zones: SettlementZonesJson; nisar: NisarZonesJson; s1: S1Json; s2: S2ChangeJson; findings: Findings }

export function Matrix({ zones, nisar, s1, s2, findings }: MatrixProps) {
  const lang = useLang()
  const win = valuesOf(findings, 'window')
  const h092 = win['h092'] ? formatValue(win['h092'], lang) : '—'
  const dS1 = win['d_s1'] ? formatValue(win['d_s1'], lang) : '—'
  const s2c = (k: string, verdict: Verdict): CellSpec => ({
    verdict,
    joiner: ' / ',
    parts: [
      { value: zones.s2.event[k]?.brightened_pct, digits: 1, source: `${SZ}#s2/event/${k}/brightened_pct`, suffix: ' %' },
      { value: zones.s2.control[k]?.brightened_pct, digits: 1, source: `${SZ}#s2/control/${k}/brightened_pct`, suffix: ' %' },
    ],
  })
  const coh = (track: string, k: string, verdict: Verdict): CellSpec => {
    const pairs = Object.keys(zones.coherence[track] ?? {}).sort()
    return {
      verdict,
      joiner: ' → ',
      parts: pairs.slice(0, 2).map((p) => ({ value: zones.coherence[track]?.[p]?.[k]?.mean, digits: 2, source: `${SZ}#coherence/${track}/${p}/${k}/mean` })),
    }
  }
  const nz = (cell: string, verdict: Verdict): CellSpec => {
    const pair = '2026-07-02_2026-07-14'
    return { verdict, parts: [{ value: nisar.stacks[T092]?.pairs[pair]?.HH.cells[cell]?.brighter_pct, digits: 1, source: `${NZ}#stacks/${T092}/pairs/${pair}/HH/cells/${cell}/brighter_pct`, suffix: ' %' }] }
  }
  const s1c = (cell: string, verdict: Verdict): CellSpec => ({
    verdict,
    parts: [{ value: s1.pairs['event']?.VV.cells[cell]?.brighter_pct, digits: 1, source: `analysis/s1-change.json#pairs/event/VV/cells/${cell}/brighter_pct`, suffix: ' %' }],
  })
  const s2d = (verdict: Verdict): CellSpec => ({
    verdict,
    joiner: ' / ',
    parts: [
      { value: s2.pairs['event']?.cells['corridor_D|built_up']?.brightened_pct, digits: 1, source: 'analysis/s2-change.json#pairs/event/cells/corridor_D|built_up/brightened_pct', suffix: ' %' },
      { value: s2.pairs['control']?.cells['corridor_D|built_up']?.brightened_pct, digits: 1, source: 'analysis/s2-change.json#pairs/control/cells/corridor_D|built_up/brightened_pct', suffix: ' %' },
    ],
  })
  const rows: { name: string; cells: (CellSpec | null)[] }[] = [
    { name: lang === 'ru' ? 'Sentinel-2: посветлело, через событие / без события' : 'Sentinel-2: brightened, across / without the event', cells: [s2c('Кочкор-Ата|corridor_A', 'seen'), s2c('Курулуш|corridor_A', 'unseen'), s2c('Бостон|corridor_C', 'unseen'), s2d('unseen')] },
    { name: lang === 'ru' ? 'NISAR 092D: когерентность, пара до → через событие' : 'NISAR 092D: coherence, pair before → across', cells: [coh(T092, 'Кочкор-Ата|corridor_A', 'seen'), coh(T092, 'Курулуш|elsewhere', 'unclear'), coh(T092, 'Бостон|corridor_C', 'unseen'), null] },
    { name: lang === 'ru' ? 'NISAR 156A: когерентность, пара до → через событие' : 'NISAR 156A: coherence, pair before → across', cells: [coh(T156, 'Кочкор-Ата|corridor_A', 'seen'), coh(T156, 'Курулуш|elsewhere', 'unclear'), coh(T156, 'Бостон|corridor_C', 'unseen'), null] },
    { name: lang === 'ru' ? `NISAR 092D через ${h092} ч: яркость выросла (днём 14.07 был дождь)` : `NISAR 092D after ${h092} h: brightness rose (rain on 14 July)`, cells: [nz('corridor_A|built_up', 'unclear'), null, nz('corridor_C|built_up', 'unseen'), nz('corridor_D|built_up', 'unseen')] },
    { name: lang === 'ru' ? `Sentinel-1 через ${dS1} сут: яркость выросла` : `Sentinel-1 after ${dS1} days: brightness rose`, cells: [s1c('corridor_A|built_up', 'unseen'), null, s1c('corridor_C|built_up', 'unseen'), s1c('corridor_D|built_up', 'unseen')] },
  ]
  const head = lang === 'ru' ? ['Метод', 'Кочкор-Ата, сай A', 'Курулуш', 'Бостон, сай C', 'Сай D'] : ['Method', 'Kochkor-Ata, sai A', 'Kurulush', 'Boston, sai C', 'Sai D']
  const verdictText: Record<Verdict, string> = { seen: SC.seen[lang], unclear: lang === 'ru' ? 'неясно' : 'unclear', unseen: SC.notSeen[lang] }
  return (
      <div className="table-scroll">
        <table className="data matrix">
          <thead>
            <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                {r.cells.map((c, i) =>
                  c ? (
                    <td key={i} className={`v-${c.verdict}`}>
                      <span className="verdict">{verdictText[c.verdict]}</span>
                      <span>
                        {c.parts.map((p, j) => (
                          <span key={j}>
                            {j > 0 && c.joiner}
                            <Num {...p} />
                          </span>
                        ))}
                      </span>
                    </td>
                  ) : (
                    <td key={i} className="v-na">{SC.na[lang]}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  )
}

export function SourcesScreen(props: MatrixProps) {
  const lang = useLang()
  return (
    <Section id="sources" title={SC.sourcesTitle[lang]} tone="surface">
      <Matrix {...props} />
      <p className="note">{SC.sourcesNote[lang]}</p>
    </Section>
  )
}
