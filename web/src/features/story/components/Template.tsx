import { Fragment } from 'react'
import type { FindingValue, LocalText } from '../../../core/data/types'
import { fillParts } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'

/** Interface copy with {placeholders} filled from finding values (numbers keep their source). */
export function Template({ text, values }: { text: LocalText; values: Record<string, FindingValue> }) {
  const lang = useLang()
  return (
    <>
      {fillParts(text[lang], values, lang).map((p, i) =>
        p.value ? (
          <span key={i} className="num" title={p.value.source}>
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  )
}
