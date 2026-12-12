import type { Findings } from '../../core/data/types'
import { useLang } from '../../core/i18n/lang'
import { Template } from '../story/components/Template'
import { findingOf } from '../story/findings'
import { DONT, PC } from './printCopy'
import { OperationalTable } from './Report'
import type { PrivateState } from './usePrivate'
import './print.css'

export function NotesView({ findings, priv }: { findings: Findings; priv: PrivateState }) {
  const lang = useLang()
  const dsp = priv.state !== 'off'
  if (dsp && priv.state !== 'ready') return <p className="status">data/private/event-private.json: not served</p>
  return (
    <div className="print-root notes">
      <section className="a4 a4-flow">
        {dsp && <div className="dsp">{PC.dsp[lang]}</div>}
        <h1>{PC.notesTitle[lang]}</h1>
        <p className="small">
          {PC.title[lang]} · {PC.author[lang]}
        </p>
        <h2>{PC.notesThree[lang]}</h2>
        <ol className="plist">
          {(['sai_a', 'window', 'rain'] as const).map((id) => {
            const x = findingOf(findings, id)
            return (
              <li key={id}>
                <Template text={x} values={x.values} />
              </li>
            )
          })}
        </ol>
        <h2>{PC.notesDont[lang]}</h2>
        <ul className="plist">
          {DONT.map((x, i) => (
            <li key={i}>{x[lang]}</li>
          ))}
        </ul>
        <h2>{PC.notesAnswers[lang]}</h2>
        <ul className="plist answers">
          {findings.answers.map((a) => (
            <li key={a.id}>
              <Template text={a} values={a.values} />
            </li>
          ))}
        </ul>
        {dsp && priv.state === 'ready' && (
          <>
            <h2>{PC.notesOperational[lang]}</h2>
            <OperationalTable reports={priv.reports} />
          </>
        )}
      </section>
    </div>
  )
}
