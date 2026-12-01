/** Physics and hit-testing for the visitor globe, kept pure so they can be tested without a canvas. */

export const IDLE_DEGREES_PER_SECOND = 0.8
export const MIN_ZOOM = 1
export const MAX_ZOOM = 2.6
export const MAX_LATITUDE = 70

export interface GlobeRotation {
  lambda: number
  phi: number
}

export interface ProjectedMarker {
  code: string
  x: number
  y: number
}

export function clampLatitude(value: number): number {
  return Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, value))
}

export function wrapLongitude(value: number): number {
  const wrapped = ((((value + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

export function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))
}

export const MAX_SPIN_DEGREES_PER_SECOND = 540

/** A flick should feel fast, not send the globe into orbit. */
export function clampSpin(velocity: number): number {
  return Math.max(-MAX_SPIN_DEGREES_PER_SECOND, Math.min(MAX_SPIN_DEGREES_PER_SECOND, velocity))
}

/** Expo-ish decay with a half-life, so a slow frame does not spin further than a fast one. */
export function inertiaStep(velocity: number, dtMs: number, halfLifeMs = 280): number {
  const decayed = velocity * Math.pow(0.5, dtMs / halfLifeMs)
  return Math.abs(decayed) < 1 ? 0 : decayed
}

/** Spike height in pixels: square-root so the top country does not flatten every other one. */
export function spikeHeight(visitors: number, maxVisitors: number, zoom: number): number {
  if (maxVisitors <= 0 || visitors <= 0) return 0
  const ratio = Math.min(1, visitors / maxVisitors)
  return (8 + 26 * Math.sqrt(ratio)) * Math.max(1, zoom)
}

/** A repeating 0→1 progress, offset so neighbouring rings do not march in step. */
export function pulseProgress(now: number, periodMs = 2400, offset = 0): number {
  return (((now / periodMs + offset) % 1) + 1) % 1
}

export function pulseRadius(progress: number, base = 3, spread = 18): number {
  return base + spread * progress
}

export function pulseOpacity(progress: number): number {
  return 0.6 * (1 - Math.min(1, Math.max(0, progress)))
}

/** Great-circle distance in degrees between two [lng, lat] pairs. */
export function angularDistanceDegrees(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180
  const [lng1, lat1] = a
  const [lng2, lat2] = b
  const cos =
    Math.sin(lat1 * toRad) * Math.sin(lat2 * toRad) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos((lng1 - lng2) * toRad)
  return Math.acos(Math.max(-1, Math.min(1, cos))) / toRad
}

/**
 * Whether a coordinate faces the viewer. The projection turns `[-lambda, -phi]`
 * to the centre of the disc, so anything within 90° of that point is visible.
 */
export function isFrontFacing(coordinate: [number, number], lambda: number, phi: number): boolean {
  return angularDistanceDegrees(coordinate, [-lambda, -phi]) <= 90
}

/**
 * A link between two markets is a great-circle arc lifted off the surface, so
 * it reads as a route above the globe rather than a border on it. `t` runs 0→1
 * along the arc and the bulge peaks in the middle.
 */
export function arcLift(t: number): number {
  const clamped = Math.min(1, Math.max(0, t))
  return 1 + 0.16 * Math.sin(Math.PI * clamped)
}

/**
 * How strongly two markets are linked: the geometric mean of their shares, so a
 * line is bright only when both ends carry real traffic.
 */
export function arcStrength(shareA: number, shareB: number): number {
  const a = Math.max(0, Math.min(100, shareA))
  const b = Math.max(0, Math.min(100, shareB))
  return Math.sqrt((a * b) / 10_000)
}

/** The nearest marker within `radius` pixels, or null. */
export function nearestMarker(markers: ProjectedMarker[], x: number, y: number, radius = 16): string | null {
  let hit: string | null = null
  let best = radius * radius
  for (const marker of markers) {
    const dx = marker.x - x
    const dy = marker.y - y
    const distance = dx * dx + dy * dy
    if (distance <= best) {
      best = distance
      hit = marker.code
    }
  }
  return hit
}
