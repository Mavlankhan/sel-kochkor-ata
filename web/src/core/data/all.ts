import type { Loaded } from './useJson'

/** All loaded, or the first error, or still loading. */
export function all<T extends Record<string, Loaded<unknown>>>(items: T): { [K in keyof T]: T[K] extends Loaded<infer D> ? D : never } | string | null {
  const values = Object.values(items)
  const failed = values.find((x) => x.state === 'error')
  if (failed && failed.state === 'error') return failed.message
  if (values.some((x) => x.state !== 'ready')) return null
  return Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.state === 'ready' ? v.data : null])) as never
}

