import type { EventDetail, Findings, S2Layers } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { Template } from '../components/Template'
import { findingOf } from '../findings'
import { SC } from '../screensCopy'
import type { SettlementZonesJson } from './analysisTypes'
import { ImageCompare } from './ImageCompare'
import { Num } from './Num'
import { RadarLazy } from './RadarLazy'
import { Section } from './Section'

const TOWN = 'Кочкор-Ата'
const ZONES = [
  ['corridor_A', 'zoneCorridor'],
  ['band_A', 'zoneBand'],
  ['elsewhere', 'zoneElsewhere'],
] as const
const TRACKS = [
  ['kochkor-ata-nisar-092d', '092 D'],
  ['kochkor-ata-nisar-156a', '156 A'],
] as const

export function SeenScreen({ event, findings, layers, zones }: { event: EventDetail; findings: Findings; layers: S2Layers; zones: SettlementZonesJson }) {
  const lang = useLang()
  const pair = event.stacks.find((s) => s.id === 'kochkor-ata-s2')?.event_pair
  if (!pair) throw new Error('event.json: no Sentinel-2 event pair')
  const sai = findingOf(findings, 'sai_a')
  const src = 'analysis/settlement-zones.json'
  return (
    <Section id="seen" title={SC.seenTitle[lang]}>
      <p className="lead">
        <Template text={sai} values={sai.values} />
      </p>
      <ImageCompare layers={layers} before={pair[0]} after={pair[1]} />
      <div className="two-col">
        <div className="table-scroll">
        <table className="data">
          <caption>{SC.tableS2[lang]}</caption>
          <thead>
            <tr>
              <th>{SC.thZone[lang]}</th>
              <th className="r">{SC.thEvent[lang]}</th>
              <th className="r">{SC.thControl[lang]}</th>
              <th className="r">{SC.thPixels[lang]}</th>
            </tr>
          </thead>
          <tbody>
            {ZONES.map(([z, name]) => {
              const k = `${TOWN}|${z}`
              const e = zones.s2.event[k]
              const c = zones.s2.control[k]
              return (
                <tr key={z} className={z === 'corridor_A' ? 'hl' : ''}>
                  <th scope="row">{SC[name][lang]}</th>
                  <td className="r"><Num value={e?.brightened_pct} digits={1} source={`${src}#s2/event/${k}/brightened_pct`} suffix=" %" /></td>
                  <td className="r"><Num value={c?.brightened_pct} digits={1} source={`${src}#s2/control/${k}/brightened_pct`} suffix=" %" /></td>
                  <td className="r"><Num value={e?.pixels} digits={0} source={`${src}#s2/event/${k}/pixels`} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
        <div className="table-scroll">
        <table className="data">
          <caption>{SC.tableCoh[lang]}</caption>
          <thead>
            <tr>
              <th>{SC.thTrack[lang]}</th>
              <th>{SC.thZone[lang]}</th>
              <th className="r">{SC.thBefore[lang]}</th>
              <th className="r">{SC.thAcross[lang]}</th>
              <th className="r">{SC.thAfter[lang]}</th>
            </tr>
          </thead>
          <tbody>
            {TRACKS.flatMap(([id, track]) => {
              const pairs = Object.keys(zones.coherence[id] ?? {}).sort()
              return ZONES.map(([z, name], i) => {
                const k = `${TOWN}|${z}`
                return (
                  <tr key={`${id}-${z}`} className={z === 'corridor_A' ? 'hl' : ''}>
                    {i === 0 && <th rowSpan={ZONES.length} scope="rowgroup">{track}</th>}
                    <th scope="row">{SC[name][lang]}</th>
                    {pairs.map((p) => (
                      <td className="r" key={p}>
                        <Num value={zones.coherence[id]?.[p]?.[k]?.mean} digits={2} source={`${src}#coherence/${id}/${p}/${k}/mean`} />
                      </td>
                    ))}
                  </tr>
                )
              })
            })}
          </tbody>
        </table>
        </div>
      </div>
      <h3 className="sub">{SC.radarTitle[lang]}</h3>
      <RadarLazy stack="kochkor-ata-nisar-092d" layers={layers} after={pair[1]} />
    </Section>
  )
}
