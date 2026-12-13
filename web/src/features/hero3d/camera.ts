// Camera path maths for the hero flight: no map objects here, so it is easy to test by eye.

export interface Cam {
  center: [number, number]
  zoom: number
  pitch: number
  bearing: number
}

const toRad = (d: number) => (d * Math.PI) / 180

/** Ground distance in metres between two lon/lat points (equirectangular is enough here). */
export function dist(a: [number, number], b: [number, number]): number {
  const x = toRad(b[0] - a[0]) * Math.cos(toRad((a[1] + b[1]) / 2))
  const y = toRad(b[1] - a[1])
  return Math.hypot(x, y) * 6371000
}

/** Compass bearing from a to b, degrees. */
export function bearing(a: [number, number], b: [number, number]): number {
  const y = Math.sin(toRad(b[0] - a[0])) * Math.cos(toRad(b[1]))
  const x = Math.cos(toRad(a[1])) * Math.sin(toRad(b[1])) - Math.sin(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.cos(toRad(b[0] - a[0]))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** Point at fraction t (0..1) of the path's length, and the heading looking `ahead` metres on. */
export function along(path: [number, number][], t: number, ahead = 2500): { at: [number, number]; heading: number } {
  const cum = [0]
  for (let i = 1; i < path.length; i++) cum.push((cum[i - 1] ?? 0) + dist(path[i - 1]!, path[i]!))
  const total = cum[cum.length - 1] ?? 0
  const pointAt = (d: number): [number, number] => {
    const k = Math.max(0, Math.min(total, d))
    let i = cum.findIndex((c) => c >= k)
    if (i <= 0) return path[0]!
    const f = (k - cum[i - 1]!) / Math.max(cum[i]! - cum[i - 1]!, 1e-9)
    const a = path[i - 1]!
    const b = path[i]!
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
  }
  const here = pointAt(t * total)
  return { at: here, heading: bearing(here, pointAt(t * total + ahead)) }
}

/** Smooth start and stop. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** Shortest-way interpolation of angles. */
export function lerpAngle(a: number, b: number, f: number): number {
  const d = ((b - a + 540) % 360) - 180
  return (a + d * f + 360) % 360
}

export const FLIGHT_MS = 4600
// where the flight stops: over Kochkor-Ata, looking down the fan (south-west)
export const END: Cam = { center: [72.4795, 41.0495], zoom: 13.55, pitch: 58, bearing: 200 }
export const START_ZOOM = 12.35
export const START_PITCH = 66

export type Phase = 'flying' | 'arrived'
