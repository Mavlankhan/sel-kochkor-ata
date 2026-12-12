import type { EventDetail, Findings, Report as Rep } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { formatDate, formatNumber } from '../../core/i18n/format'
import { useLang } from '../../core/i18n/lang'
import { Template } from '../story/components/Template'
import { findingOf } from '../story/findings'
import { PC } from './printCopy'
import type { FiguresJson } from './printTypes'
import type { PrivateState } from './usePrivate'
import './print.css'

function Page({ n, total, dsp, children }: { n: number; total: number; dsp: boolean; children: React.ReactNode }) {
  const lang = useLang()
  return (
    <section className={dsp ? "a4 a4-dsp" : "a4"}>
      {dsp && <div className="dsp">{PC.dsp[lang]}</div>}
      {children}
      <footer className="a4-foot">
        <span>{PC.author[lang]}</span>
        <span>
          {PC.page[lang]} {n}/{total}
        </span>
      </footer>
    </section>
  )
}

export function OperationalTable({ reports }: { reports: Rep[] }) {
  const lang = useLang()
  const rows = reports.flatMap((r) => r.figures.map((f) => ({ r, f })))
  const yards = rows.filter((x) => x.f.key === 'yards_flooded').reduce((a, x) => a + x.f.value, 0)
  const inside = rows.filter((x) => x.f.key === 'houses_water_inside').reduce((a, x) => a + x.f.value, 0)
  return (
    <table className="ptable">
      <caption>{PC.operational[lang]}</caption>
      <thead>
        <tr>
          <th>{PC.thScope[lang]}</th>
          <th>{PC.thWhat[lang]}</th>
          <th className="r">{PC.thValue[lang]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ f }, i) => (
          <tr key={i}>
            <td>{f.scope[lang]}</td>
            <td>{f.label[lang]}</td>
            <td className="r">{formatNumber(f.value, 0, lang)}</td>
          </tr>
        ))}
        <tr className="sum">
          <td colSpan={2}>{PC.sum[lang]}</td>
          <td className="r">
            {formatNumber(yards, 0, lang)} / {formatNumber(inside, 0, lang)}
          </td>
        </tr>
      </tbody>
      {reports[0]?.note && (
        <tfoot>
          <tr>
            <td colSpan={3}>{reports[0].note[lang]}</td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}

export function ReportView({ event, findings, figures, priv }: { event: EventDetail; findings: Findings; figures: FiguresJson; priv: PrivateState }) {
  const lang = useLang()
  const dsp = priv.state !== 'off'
  if (dsp && priv.state !== 'ready') return <p className="status">{priv.state === 'loading' ? '…' : 'data/private/event-private.json: not served (run the dev server with SEL_PRIVATE=1)'}</p>
  const pub = event.reports.find((r) => r.public && r.figures.length > 0)
  const f = figures.figures
  const sai = findingOf(findings, 'sai_a')
  const big = (k: string) => pub?.figures.find((x) => x.key === k)
  const date = (iso?: string) => (iso ? formatDate(iso, lang) : '')
  return (
    <div className="print-root">
      <Page n={1} total={2} dsp={dsp}>
        <header className="a4-head">
          <p className="conf">{PC.conference[lang]}</p>
          <h1>{PC.title[lang]}</h1>
          <p className="sub">{PC.subtitle[lang]}</p>
          <p className="by">{PC.author[lang]}</p>
          <p className="by small">{PC.trace[lang]} {PC.notOfficial[lang]}</p>
          {dsp && <p className="dsp-note">{PC.dspNote[lang]}</p>}
        </header>
        <div className="event-row">
          <div className="event-box">
            <h2>{PC.event[lang]}</h2>
            <p>
              {formatDate(event.date, lang)}, ~{event.time_local} · {event.place[lang]}
            </p>
            {pub && (
              <p className="big-nums">
                <b>{formatNumber(big('yards_flooded')?.value ?? 0, 0, lang)}</b> {big('yards_flooded')?.label[lang]} ·{' '}
                <b>{formatNumber(big('houses_water_inside')?.value ?? 0, 0, lang)}</b> {big('houses_water_inside')?.label[lang]}
                <br />
                <span className="small">{pub.label[lang]}</span>
              </p>
            )}
          </div>
          {dsp && priv.state === 'ready' && <OperationalTable reports={priv.reports} />}
        </div>
        <h2>{PC.mainFinding[lang]}</h2>
        <p className="lead">
          <Template text={sai} values={sai.values} />
        </p>
        <div className="figs">
          {(['s2-before', 's2-after'] as const).map((k) => (
            <figure key={k}>
              <img src={dataUrl(f[k]?.file ?? '')} alt="" />
              <figcaption>
                <b>{k === 's2-before' ? PC.before[lang] : PC.after[lang]}</b> · {date(f[k]?.date)} · {f[k]?.source}
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="small">{PC.overlays[lang]}</p>
      </Page>
      <Page n={2} total={2} dsp={dsp}>
        <div className="p2">
          <figure className="coh">
            <img src={dataUrl(f['coherence']?.file ?? '')} alt="" />
            <figcaption>
              <b>{PC.cohCaption[lang]}</b> · {date(f['coherence']?.from)} → {date(f['coherence']?.to)} · {f['coherence']?.source}
            </figcaption>
          </figure>
          <div className="p2-text">
            {(['unseen', 'kurulush', 'window', 'rain'] as const).map((id) => {
              const x = findingOf(findings, id)
              return (
                <p key={id}>
                  <Template text={x} values={x.values} />
                </p>
              )
            })}
          </div>
        </div>
        <h2>{PC.questions[lang]}</h2>
        <ol className="plist">
          {findings.questions.map((q) => (
            <li key={q.id}>
              <Template text={q} values={q.values} />
            </li>
          ))}
        </ol>
        <h2>{PC.limits[lang]}</h2>
        <ul className="plist">
          {findings.limits.map((q) => (
            <li key={q.id}>
              <Template text={q} values={q.values} />
            </li>
          ))}
        </ul>
        <p className="small">{PC.sources[lang]}</p>
      </Page>
    </div>
  )
}
