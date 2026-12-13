import type { FindingValue } from '../data/types'
import type { Lang } from './lang'

/** Number in the reader's convention: "13,8" in Russian, "13.8" in English. */
export function formatNumber(value: number, digits: number | null, lang: Lang): string {
  const d = digits ?? 0
  const text = new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(value)
  return text.replace(/^-/, '\u2212') // a real minus sign, not a hyphen
}

export function formatValue(v: FindingValue, lang: Lang): string {
  return typeof v.value === 'number' ? formatNumber(v.value, v.digits, lang) : v.value
}

/** Splits a template "… {name} …" into text and value parts, so values can be styled. */
export function fillParts(
  template: string,
  values: Record<string, FindingValue>,
  lang: Lang,
): { text: string; value?: FindingValue }[] {
  const parts: { text: string; value?: FindingValue }[] = []
  let last = 0
  for (const m of template.matchAll(/\{(\w+)\}/g)) {
    const v = values[m[1] ?? '']
    if (!v) throw new Error(`no value for {${m[1]}} in a finding`)
    parts.push({ text: template.slice(last, m.index) })
    parts.push({ text: formatValue(v, lang), value: v })
    last = (m.index ?? 0) + m[0].length
  }
  parts.push({ text: template.slice(last) })
  return parts
}

/** "13 июля 2026" / "13 July 2026" (no "г."), from an ISO date. */
export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T00:00:00`)
  const text = d.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return text.replace(/\s*г\.$/u, '')
}
