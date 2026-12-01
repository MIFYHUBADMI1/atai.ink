/**
 * Pure view helpers for the click heatmap. The stored cells already carry the
 * page, position and count; nothing here recalculates a click.
 */

import { PREVIEW_PARAM } from "@/lib/analytics/product/preview"
import type { ProductHeatmapCell } from "@/lib/analytics/product/summary"

export interface ClickZonePage {
  path: string
  total: number
  cells: ProductHeatmapCell[]
}

export const VIEWPORTS = {
  desktop: { width: 1280, height: 800, label: "Desktop" },
  mobile: { width: 390, height: 844, label: "Mobile" },
} as const

export type ClickViewport = keyof typeof VIEWPORTS

/** Pages grouped by URL, hottest first, so the selector reads like a ranking. */
export function groupClickZones(cells: ProductHeatmapCell[]): ClickZonePage[] {
  const byPath = new Map<string, ProductHeatmapCell[]>()
  for (const cell of cells) {
    const list = byPath.get(cell.path) ?? []
    list.push(cell)
    byPath.set(cell.path, list)
  }
  return [...byPath.entries()]
    .map(([path, list]) => ({
      path,
      total: list.reduce((sum, cell) => sum + cell.count, 0),
      cells: [...list].sort((a, b) => b.count - a.count || a.xPct - b.xPct || a.yPct - b.yPct),
    }))
    .sort((a, b) => b.total - a.total || a.path.localeCompare(b.path))
}

/**
 * A route with a parameter (`/orders/:id`, `/blog/[slug]`, `/docs/[...rest]`)
 * has no single page to load, so the preview draws a wireframe instead.
 */
export function isDynamicRoute(path: string): boolean {
  return path.split("/").some((segment) => segment.startsWith(":") || /^\[.*\]$/.test(segment) || segment === "*")
}

/**
 * A path is only ever previewed on the site it was recorded on. Without that
 * origin there is no address to load, and a relative one would render this
 * workspace's own page — so the frame is not attempted at all.
 */
export function previewBlocker(
  path: string,
  options: { siteUrl?: string | null } = {},
): "dynamic" | "origin" | null {
  if (isDynamicRoute(path)) return "dynamic"
  if (!siteOrigin(options.siteUrl)) return "origin"
  return null
}

/** The site's origin, or null when the stored address is not an http(s) URL. */
function siteOrigin(siteUrl?: string | null): string | null {
  if (!siteUrl) return null
  try {
    const url = new URL(siteUrl)
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null
  } catch {
    return null
  }
}

/**
 * The address the frame loads. A connected business (or a deployed app) lives
 * on its own origin, so a recorded `/register` means that site's `/register`,
 * never this workspace's.
 */
export function previewUrl(
  path: string,
  siteUrl?: string | null,
  options: { preview?: boolean } = {},
): string {
  const origin = siteOrigin(siteUrl)
  if (!origin) return path
  // Root-relative to the site. Collapsing the leading slashes also stops a
  // stored `//other-host` from turning into a protocol-relative URL.
  const url = new URL(`/${path.replace(/^\/+/, "")}`, origin)
  if (options.preview) url.searchParams.set(PREVIEW_PARAM, "1")
  return url.toString()
}

export { PREVIEW_PARAM }

/** What the address bar shows: the host as well as the path when the page is remote. */
export function previewLabel(path: string, siteUrl?: string | null): string {
  const url = previewUrl(path, siteUrl)
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname}`
  } catch {
    return path
  }
}

/**
 * The frame is drawn at its real size and scaled down to fit both the available
 * width and a sensible maximum height (a phone frame is 844px tall).
 */
export function previewScale(
  availableWidth: number,
  frame: { width: number; height: number },
  maxHeight = 760,
): number {
  if (availableWidth <= 0 || frame.width <= 0 || frame.height <= 0) return 1
  return Math.min(1, availableWidth / frame.width, maxHeight / frame.height)
}

/** 0–1 weight for a zone, square-rooted so the top zone does not swallow the rest. */
export function zoneIntensity(count: number, max: number): number {
  if (max <= 0 || count <= 0) return 0
  return Math.sqrt(Math.min(1, count / max))
}

/** Blob diameter in page pixels, before the preview is scaled down. */
export function zoneSize(intensity: number): number {
  return Math.round(64 + 130 * Math.max(0, Math.min(1, intensity)))
}

export function zoneShare(count: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((count / total) * 100)
}

export function zoneKey(cell: ProductHeatmapCell): string {
  return `${cell.path}-${cell.xPct}-${cell.yPct}`
}

export function formatZoneCoordinate(cell: ProductHeatmapCell): string {
  return `X: ${cell.xPct}% • Y: ${cell.yPct}%`
}
