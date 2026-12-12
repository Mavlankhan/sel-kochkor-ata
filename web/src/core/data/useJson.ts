import { useEffect, useState } from 'react'

export type Loaded<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T }

/** URL of a file in data/web/ (served at <base>data/ in dev and in the build). */
export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}`
}

/** Loads one JSON file from data/web/. Errors are shown, never turned into empty data. */
export function useJson<T>(path: string): Loaded<T> {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    fetch(dataUrl(path))
      .then((r) => {
        if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
        return r.json() as Promise<T>
      })
      .then((data) => alive && setLoaded({ state: 'ready', data }))
      .catch((e: unknown) => alive && setLoaded({ state: 'error', message: String(e) }))
    return () => {
      alive = false
    }
  }, [path])
  return loaded
}
