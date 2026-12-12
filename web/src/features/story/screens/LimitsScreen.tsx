import type { Findings } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { Template } from '../components/Template'
import { SC } from '../screensCopy'
import { Section } from './Section'

export function LimitsScreen({ findings }: { findings: Findings }) {
  const lang = useLang()
  return (
    <>
      <Section id="field" title={SC.fieldTitle[lang]}>
        <p className="lead">{SC.fieldLead[lang]}</p>
        <ol className="questions">
          {findings.questions.map((q) => (
            <li key={q.id}>
              <Template text={q} values={q.values} />
            </li>
          ))}
        </ol>
      </Section>
      <Section id="limits" title={SC.limitsTitle[lang]} tone="surface">
        <ul className="limits">
          {findings.limits.map((l) => (
            <li key={l.id}>
              <Template text={l} values={l.values} />
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
