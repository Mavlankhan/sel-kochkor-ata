import { useEffect, useState } from 'react'
import type { Report } from '../../core/data/types'

/** ?private=1 → unpublished reports from the local dev server (SEL_PRIVATE=1 only). In any
 * build this request gets 404, and the official-use pages show an error instead of numbers. */
export function wantsPrivate(): boolean {
  return new URLSearchParams(window.location.search).get('private') === '1'
}

export type PrivateState = { state: 'off' } | { state: 'loading' } | { state: 'error' } | { state: 'ready'; reports: Report[] }

export function usePrivate(): PrivateState {
  const want = wantsPrivate()
  const [st, setSt] = useState<PrivateState>(want ? { state: 'loading' } : { state: 'off' })
  useEffect(() => {
    if (!want) return
    fetch(`${import.meta.env.BASE_URL}private/event-private.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ reports: Report[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => setSt({ state: 'ready', reports: d.reports }))
      .catch(() => setSt({ state: 'error' }))
  }, [want])
  return st
}
