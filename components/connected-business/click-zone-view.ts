/**
 * Pure view helpers for the click heatmap. The stored cells already carry the
 * page, position and count; nothing here recalculates a click.
 */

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
 * Atai's own workspace routes are never previewed inside the workspace: the
 * analytics page embedding itself would recurse.
 */
export function isWorkspaceRoute(path: string): boolean {
  return /^\/(business|project|admin|api|cofounder)(\/|$)/.test(path)
}

/** The reason a page cannot be shown live, or null when it can. */
export function previewBlocker(path: string): "dynamic" | "workspace" | null {
  if (isDynamicRoute(path)) return "dynamic"
  if (isWorkspaceRoute(path)) return "workspace"
  return null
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
