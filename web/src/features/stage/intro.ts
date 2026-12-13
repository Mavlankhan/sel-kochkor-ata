// The two opening camera moves to choose from. Both stay over the Sentinel-2 image (no grey,
// unidentified ground), last INTRO_MS, ease in and out, and turn by at most MAX_TURN degrees.
//   a: glide down sai A's channel — a smooth curve through 4 points of the channel, not every bend
//   b: slow tilt and zoom in towards Kochkor-Ata; the channel line fades in (no motion along it)
import type { Cam } from './sections'

export type IntroVariant = 'a' | 'b'
export const INTRO_MS = 7000
export const MAX_TURN = 30

type LL = [number, number]

/** Smooth start and stop (quintic smootherstep: gentle at both ends, no jerk). */
export const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

const lerp = (a: number, b: number, f: number) => a + (b - a) * f

/** Shortest-way interpolation of angles. */
export function lerpAngle(a: number, b: number, f: number): number {
  const d = ((b - a + 540) % 360) - 180
  return (a + d * f + 360) % 360
}

function turn(a: number, b: number): number {
  return Math.abs(((b - a + 540) % 360) - 180)
}

/** Centripetal-free uniform Catmull-Rom through the points (ends repeated). */
function catmull(points: LL[], t: number): LL {
  const n = points.length - 1
  const x = Math.min(n - 1e-9, Math.max(0, t * n))
  const i = Math.floor(x)
  const f = x - i
  const p0 = points[Math.max(0, i - 1)]!
  const p1 = points[i]!
  const p2 = points[Math.min(n, i + 1)]!
  const p3 = points[Math.min(n, i + 2)]!
  const c = (k: 0 | 1) =>
    0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f * f * f)
  return [c(0), c(1)]
}

function bearing(a: LL, b: LL): number {
  const r = Math.PI / 180
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r)
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** The channel points inside [lat0, lat1] (north to south), reduced to 4 control points. */
export function controlPoints(path: LL[], lat0: number, lat1: number): LL[] {
  const inside = path.filter((p) => p[1] <= lat0 && p[1] >= lat1)
  if (inside.length < 4) return inside
  return [0, 1 / 3, 2 / 3, 1].map((f) => inside[Math.round(f * (inside.length - 1))]!)
}

export interface Intro {
  start: Cam
  end: Cam
  at: (t: number) => Cam // t: 0..1 of time
  channelFrom: number // when the channel line starts to fade in (share of the move)
  maskFrom: number // when the brightened built-up mask fades in
}

// a: from the upper part of the channel inside the image down to the fan, looking down-slope
const A_LAT = [41.075, 41.045] as const
const A_ZOOM = [14.3, 14.4] as const
const A_PITCH = [50, 47] as const

export function introA(path: LL[]): Intro {
  const ctrl = controlPoints(path, A_LAT[0], A_LAT[1])
  const first = ctrl[0] ?? path[0]!
  const last = ctrl[ctrl.length - 1] ?? path[path.length - 1]!
  // one general heading (first → last control point); the camera turns smoothly within
  // ±MAX_TURN/2 of it instead of following the channel's bends
  const general = bearing(first, last)
  const h0 = lerpAngle(general, bearing(first, ctrl[1] ?? last), 0.5)
  const h1 = general
  const startB = turn(general, h0) > MAX_TURN / 2 ? general : h0
  const at = (t: number): Cam => {
    const e = smooth(t)
    return {
      center: catmull(ctrl, e),
      zoom: lerp(A_ZOOM[0], A_ZOOM[1], e),
      pitch: lerp(A_PITCH[0], A_PITCH[1], e),
      bearing: lerpAngle(startB, h1, e),
    }
  }
  return { start: at(0), end: at(1), at, channelFrom: 0, maskFrom: 0.75 }
}

export function introB(end: Cam): Intro {
  const start: Cam = { center: [end.center[0] - 0.004, end.center[1] - 0.006], zoom: end.zoom - 0.45, pitch: 12, bearing: end.bearing - 14 }
  const at = (t: number): Cam => {
    const e = smooth(t)
    return {
      center: [lerp(start.center[0], end.center[0], e), lerp(start.center[1], end.center[1], e)],
      zoom: lerp(start.zoom, end.zoom, e),
      pitch: lerp(start.pitch, end.pitch, e),
      bearing: lerpAngle(start.bearing, end.bearing, e),
    }
  }
  return { start, end, at, channelFrom: 0.3, maskFrom: 0.75 }
}

export function introVariant(): IntroVariant {
  const v = new URLSearchParams(window.location.search).get('cam')
  return v === 'a' ? 'a' : 'b'
}
