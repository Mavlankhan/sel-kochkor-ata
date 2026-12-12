import type { Findings } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { Template } from '../components/Template'
import { findingOf } from '../findings'
import { SC } from '../screensCopy'
import { Section } from './Section'

export function UnseenScreen({ findings }: { findings: Findings }) {
  const lang = useLang()
  const items = [
    ['unseen', 'card-unseen'],
    ['kurulush', 'card-unclear'],
    ['window', 'card-plain'],
  ] as const
  return (
    <Section id="unseen" title={SC.unseenTitle[lang]} tone="surface">
      <div className="stack">
        {items.map(([id, cls]) => {
          const f = findingOf(findings, id)
          return (
            <article key={id} className={`block ${cls}`}>
              <p>
                <Template text={f} values={f.values} />
              </p>
            </article>
          )
        })}
      </div>
    </Section>
  )
}
