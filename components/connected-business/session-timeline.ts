/**
 * Presentation model for the session timeline explorer.
 *
 * Everything here is pure: it turns a stored session into the rows a founder
 * reads (page sections, click clusters, scroll marks, exit markers) without
 * touching how the session was fetched or scored. The UI component and its
 * tests share these rules so a rendered timeline can be asserted exactly.
 */

import type { ProductTimelineEvent } from "@/lib/analytics/product/insights"

export type TimelineEventKind = "page_view" | "click" | "scroll" | "leave" | "custom"

export type TimelineFilterId = "all" | "pages" | "clicks" | "scrolls" | "other"

export interface TimelineFilterOption {
  id: TimelineFilterId
  label: string
}

export const TIMELINE_FILTERS: readonly TimelineFilterOption[] = [
  { id: "all", label: "All" },
  { id: "pages", label: "Page views" },
  { id: "clicks", label: "Clicks" },
  { id: "scrolls", label: "Scrolls" },
  { id: "other", label: "Other" },
] as const

export type SessionAvatarTone = "sky" | "violet" | "emerald" | "amber" | "rose" | "indigo" | "teal"

const AVATAR_TONES: readonly SessionAvatarTone[] = ["sky", "violet", "emerald", "amber", "rose", "indigo", "teal"]

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
})

const TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

const CLOCK_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})

/** "Dec 1, 2026 • 00:13" — UTC, so server HTML and hydration agree. */
export function formatSessionMoment(ms: number): string {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return "—"
  return `${DATE_FORMAT.format(date)} • ${TIME_FORMAT.format(date)}`
}

/** "00:13:08" — the exact event time. */
export function formatEventClock(ms: number): string {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return "—"
  return CLOCK_FORMAT.format(date)
}

/** "+4s" / "+1m 2s" — elapsed since the session started. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `+${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return rest === 0 ? `+${minutes}m` : `+${minutes}m ${rest}s`
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return remaining === 0 ? `+${hours}h` : `+${hours}h ${remaining}m`
}

/** "1m 17s" — first event to last event. */
export function formatSessionDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—"
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return remaining === 0 ? `${hours}h` : `${hours}h ${remaining}m`
}

/** The short hash the card shows: "#a6a9de". A `sess_`/`session-` prefix is dropped. */
export function shortSessionId(sessionId: string): string {
  const stripped = sessionId.replace(/^sess(ion)?[-_]/i, "").replace(/[^a-z0-9]/gi, "")
  return (stripped || sessionId).slice(0, 6)
}

/** Two characters for the avatar, from the same short hash. */
export function sessionInitials(sessionId: string): string {
  return shortSessionId(sessionId).slice(0, 2).toUpperCase()
}

/** Deterministic avatar colour: the same session always has the same tint. */
export function sessionAvatarTone(sessionId: string): SessionAvatarTone {
  let hash = 0
  for (const char of sessionId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return AVATAR_TONES[hash % AVATAR_TONES.length]
}

/**
 * A scroll mark is stored as `name: "scroll_depth"` with `kind: "custom"`
 * (the collector's allowed kinds do not include it), so classify by name as
 * well as kind. `page_leave` also carries `scrollDepth`, which is why leave is
 * decided first.
 */
export function classifyTimelineEvent(event: ProductTimelineEvent): TimelineEventKind {
  if (event.kind === "page_view") return "page_view"
  if (event.kind === "click") return "click"
  if (event.kind === "page_leave") return "leave"
  if (event.kind === "scroll_depth" || event.name === "scroll_depth") return "scroll"
  return "custom"
}

export function clickLabel(event: ProductTimelineEvent): string {
  return event.element?.label || event.element?.role || event.name
}

function clickSignature(event: ProductTimelineEvent): string {
  return `${event.path ?? ""}|${clickLabel(event)}|${event.element?.role ?? ""}`
}

/** Unique consecutive page paths, in visit order. */
export function sessionPageTrail(events: ProductTimelineEvent[]): string[] {
  const trail: string[] = []
  for (const event of events) {
    if (classifyTimelineEvent(event) !== "page_view" || !event.path) continue
    if (trail[trail.length - 1] === event.path) continue
    trail.push(event.path)
  }
  return trail
}

/**
 * The tiny colour strip on a session card: one dot per event, in order, capped
 * so a 200-event session does not turn the card into a barcode.
 */
export function sessionActivityStrip(
  events: ProductTimelineEvent[],
  limit = 14,
): { kinds: TimelineEventKind[]; hidden: number } {
  const kinds = events.map(classifyTimelineEvent)
  return { kinds: kinds.slice(0, Math.max(0, limit)), hidden: Math.max(0, kinds.length - limit) }
}

export interface TimelinePageItem {
  type: "page_view"
  key: string
  event: ProductTimelineEvent
  path: string
  /** How many events happened on this page before the next one. */
  actions: number
}

export interface TimelineClickItem {
  type: "click"
  key: string
  path?: string
  label: string
  role?: string
  events: ProductTimelineEvent[]
}

export interface TimelineScrollItem {
  type: "scroll"
  key: string
  event: ProductTimelineEvent
}

export interface TimelineLeaveItem {
  type: "leave"
  key: string
  event: ProductTimelineEvent
}

export interface TimelineCustomItem {
  type: "custom"
  key: string
  event: ProductTimelineEvent
}

export type TimelineItem =
  | TimelinePageItem
  | TimelineClickItem
  | TimelineScrollItem
  | TimelineLeaveItem
  | TimelineCustomItem

/**
 * Group consecutive identical clicks on the same page into one row. "Identical"
 * means the same path and the same element; "consecutive" means nothing (a
 * page view, a scroll, another element) happened in between.
 */
export function buildTimelineItems(
  events: ProductTimelineEvent[],
  options: { grouped?: boolean } = {},
): TimelineItem[] {
  const grouped = options.grouped ?? true
  const items: TimelineItem[] = []

  events.forEach((event, index) => {
    const kind = classifyTimelineEvent(event)
    const key = `${event.timestamp}-${index}`

    if (kind === "click") {
      const previous = items[items.length - 1]
      if (grouped && previous?.type === "click" && clickSignature(previous.events[0]) === clickSignature(event)) {
        previous.events.push(event)
        return
      }
      items.push({
        type: "click",
        key,
        ...(event.path ? { path: event.path } : {}),
        label: clickLabel(event),
        ...(event.element?.role ? { role: event.element.role } : {}),
        events: [event],
      })
      return
    }

    if (kind === "page_view") {
      items.push({ type: "page_view", key, event, path: event.path ?? "?", actions: 0 })
      return
    }

    if (kind === "scroll") {
      items.push({ type: "scroll", key, event })
      return
    }

    if (kind === "leave") {
      items.push({ type: "leave", key, event })
      return
    }

    items.push({ type: "custom", key, event })
  })

  let page: TimelinePageItem | null = null
  for (const item of items) {
    if (item.type === "page_view") {
      page = item
      continue
    }
    if (page) page.actions += item.type === "click" ? item.events.length : 1
  }

  return items
}

function matchesFilter(item: TimelineItem, filter: TimelineFilterId): boolean {
  if (filter === "all") return true
  if (filter === "pages") return item.type === "page_view"
  if (filter === "clicks") return item.type === "click"
  if (filter === "scrolls") return item.type === "scroll"
  return item.type === "leave" || item.type === "custom"
}

export function filterTimelineItems(items: TimelineItem[], filter: TimelineFilterId): TimelineItem[] {
  return filter === "all" ? items : items.filter((item) => matchesFilter(item, filter))
}

export type TimelineFilterCounts = Record<TimelineFilterId, number>

export function timelineFilterCounts(items: TimelineItem[]): TimelineFilterCounts {
  const counts: TimelineFilterCounts = { all: 0, pages: 0, clicks: 0, scrolls: 0, other: 0 }
  for (const item of items) {
    const weight = item.type === "click" ? item.events.length : 1
    counts.all += weight
    if (item.type === "page_view") counts.pages += weight
    else if (item.type === "click") counts.clicks += weight
    else if (item.type === "scroll") counts.scrolls += weight
    else counts.other += weight
  }
  return counts
}

/** The breadcrumb shown on a card: at most `limit` paths plus the hidden count. */
export function sessionBreadcrumb(
  paths: string[],
  limit = 2,
): { shown: string[]; extra: number } {
  return { shown: paths.slice(0, Math.max(0, limit)), extra: Math.max(0, paths.length - limit) }
}
