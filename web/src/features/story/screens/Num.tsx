import { formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'

/** A number read from data/web/; the tooltip names the file and key. */
export function Num({ value, digits, source, suffix }: { value: number | null | undefined; digits: number; source: string; suffix?: string }) {
  const lang = useLang()
  if (value == null || Number.isNaN(value)) return <span className="num muted">—</span>
  return (
    <span className="num" title={source}>
      {formatNumber(value, digits, lang)}
      {suffix}
    </span>
  )
}
