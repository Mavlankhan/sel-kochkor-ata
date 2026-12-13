import { dataUrl } from '../../core/data/useJson'
import { useLang } from '../../core/i18n/lang'
import { AC } from './analysisCopy'
import type { AnalysisData } from './AnalysisPage'

const T092 = 'kochkor-ata-nisar-092d'
const T156 = 'kochkor-ata-nisar-156a'

function csv(rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n'
}

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Files to take away: the map layers as they are in data/web/, tables as CSV built here from
 * the same JSON (no new numbers), and the printed public materials. */
export function Downloads({ data }: { data: AnalysisData }) {
  const lang = useLang()
  const geo: [string, string][] = [
    ['analysis/corridors.geojson', AC.dl.corridors[lang]],
    ['analysis/bands.geojson', AC.dl.bands[lang]],
    ['analysis/basins.geojson', AC.dl.basins[lang]],
    ['analysis/channels.geojson', AC.dl.channels[lang]],
    ['analysis/settlements.geojson', AC.dl.settlements[lang]],
    ['analysis/false-corridors.geojson', AC.dl.falses[lang]],
  ]
  const zonesCsv = () => {
    const z = data.zones
    const pairs = (t: string) => Object.keys(z.coherence[t] ?? {}).sort().slice(0, 2)
    const head = ['village_zone', 's2_pixels', 's2_brightened_pct_event', 's2_brightened_pct_control', ...[T092, T156].flatMap((t) => pairs(t).map((p) => `coherence_${t.slice(-4)}_${p}`))]
    const rows = Object.keys(z.s2.event).map((k) => [
      k,
      z.s2.event[k]?.pixels,
      z.s2.event[k]?.brightened_pct,
      z.s2.control[k]?.brightened_pct,
      ...[T092, T156].flatMap((t) => pairs(t).map((p) => z.coherence[t]?.[p]?.[k]?.mean)),
    ])
    save('settlement-zones.csv', csv([head, ...rows]))
  }
  const rainCsv = () => {
    const h = data.rain.half_hourly_mm
    const keys = Object.keys(Object.values(h)[0] ?? {})
    save('rain-half-hourly-mm.csv', csv([['start_utc', ...keys], ...Object.keys(h).sort().map((t) => [t, ...keys.map((k) => h[t]?.[k])])]))
  }
  const falseCsv = () => {
    const rows: (string | number | boolean)[][] = [['track', 'n', 'shift_east_m', 'shift_north_m', 'coherence_drop', 'as_low_as_real', 'real_drop']]
    for (const [t, s] of Object.entries(data.falseCorridors.stacks)) {
      ;(s.positions ?? []).forEach((p, i) => rows.push([t, i + 1, p.east_m, p.north_m, p.drop, p.drop <= s.observed_drop, s.observed_drop]))
    }
    save('false-corridors.csv', csv(rows))
  }
  const base = import.meta.env.BASE_URL
  return (
    <div className="an-dl">
      <h2 className="an-h2">{AC.dl.geo[lang]}</h2>
      <ul>
        {geo.map(([f, label]) => (
          <li key={f}>
            <a href={dataUrl(f)} download>
              {label}
            </a>{' '}
            <span className="mono an-muted">{f.split('/').pop()}</span>
          </li>
        ))}
      </ul>
      <h2 className="an-h2">{AC.dl.tables[lang]}</h2>
      <ul>
        <li><button type="button" className="an-linkbtn" onClick={zonesCsv}>{AC.dl.zonesCsv[lang]}</button></li>
        <li><button type="button" className="an-linkbtn" onClick={rainCsv}>{AC.dl.rainCsv[lang]}</button></li>
        <li><button type="button" className="an-linkbtn" onClick={falseCsv}>{AC.dl.falseCsv[lang]}</button></li>
      </ul>
      <h2 className="an-h2">{AC.dl.docs[lang]}</h2>
      <ul>
        <li><a href={`${base}materials/report-ru.pdf`} download>{AC.dl.reportRu[lang]}</a></li>
        <li><a href={`${base}materials/report-en.pdf`} download>{AC.dl.reportEn[lang]}</a></li>
        <li><a href={`${base}materials/notes-ru.pdf`} download>{AC.dl.notes[lang]}</a></li>
        <li><a href={`?view=report${lang === 'en' ? '&lang=en' : ''}`} target="_blank" rel="noreferrer">{AC.dl.print[lang]}</a></li>
      </ul>
    </div>
  )
}
