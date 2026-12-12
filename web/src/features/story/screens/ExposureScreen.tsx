import type { EventDetail } from '../../../core/data/types'
import { formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { SC } from '../screensCopy'
import type { ExposureJson } from './analysisTypes'
import { Num } from './Num'
import { Section } from './Section'

const ROWS = ['corridor_A', 'band_A', 'corridor_C', 'band_C', 'corridor_D', 'band_D', 'elsewhere'] as const

export function ExposureScreen({ exposure, event }: { exposure: ExposureJson; event: EventDetail }) {
  const lang = useLang()
  const zoneName = (z: string) => {
    if (z === 'elsewhere') return SC.zoneElsewhere[lang]
    const [kind, sai] = z.split('_')
    if (kind === 'corridor') return lang === 'ru' ? `коридор сая ${sai}` : `sai ${sai} corridor`
    return lang === 'ru' ? `полосы у сая ${sai}` : `bands beside sai ${sai}`
  }
  const report = event.reports.find((r) => r.public && r.figures.length > 0)
  return (
    <Section id="exposure" title={SC.exposureTitle[lang]}>
      <div className="split">
        <table className="data">
          <thead>
            <tr>
              <th>{SC.thZone[lang]}</th>
              <th className="r">{SC.thBuildings[lang]}</th>
              <th className="r">{SC.thRoads[lang]}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((z) => (
              <tr key={z} className={z === 'corridor_A' ? 'hl' : ''}>
                <th scope="row">{zoneName(z)}</th>
                <td className="r"><Num value={exposure.zones[z]?.buildings} digits={0} source={`analysis/exposure-zones.json#zones/${z}/buildings`} /></td>
                <td className="r"><Num value={exposure.zones[z]?.roads_km} digits={1} source={`analysis/exposure-zones.json#zones/${z}/roads_km`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          {report && (
            <div className="mchs">
              {report.figures.slice(0, 2).map((f) => (
                <p key={f.key} className="mchs-row">
                  <span className="mchs-n">{formatNumber(f.value, 0, lang)}</span> <span>{f.label[lang]}</span>
                </p>
              ))}
              <p className="mchs-src">{report.label[lang]}</p>
            </div>
          )}
          <p className="note">{SC.exposureNote[lang]}</p>
          <p className="note">{exposure.source}</p>
        </div>
      </div>
    </Section>
  )
}
