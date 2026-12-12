import type { Finding, FindingValue, Findings } from '../../core/data/types'

export function findingOf(findings: Findings, id: string): Finding {
  const f = [...findings.findings, ...findings.questions, ...findings.limits, ...findings.answers].find((x) => x.id === id)
  if (!f) throw new Error(`analysis/findings.json has no finding "${id}"`)
  return f
}

export function valuesOf(findings: Findings, id: string): Record<string, FindingValue> {
  return findingOf(findings, id).values
}
