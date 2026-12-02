import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"

/**
 * When to offer the analytics fix brief.
 *
 * Two gates: the last download or dismissal must be a week old, and the window
 * must hold a severe signal. Soft findings (a shallow page, a form that loses
 * half its starters) still go into the brief when it is opened, but they do not
 * pop a modal on their own — a nudge that fires on a single abandoned form is
 * the kind of nudge people learn to close without reading.
 */

export const ANALYTICS_BRIEF_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

/** The severe-signal floors the modal is allowed to act on. */
const SEVERE_DEAD_CLICKS = 5
const SEVERE_EXIT_MIN_EXITS = 3
const SEVERE_EXIT_RATE = 0.4
const SEVERE_FUNNEL_MIN_REACHED = 5
const SEVERE_FUNNEL_DROP = 0.3

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

function defaultStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null
  } catch {
    return null
  }
}

/** One record per business, holding the ISO time of the last answer. */
export function analyticsBriefPromptKey(businessId: string): string {
  return `analytics_fix_brief_downloaded_${businessId}`
}

export function readAnalyticsBriefPrompt(businessId: string, store: Store | null = defaultStore()): number | null {
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(analyticsBriefPromptKey(businessId))
  } catch {
    return null
  }
  if (!raw) return null
  const at = Date.parse(raw)
  if (!Number.isFinite(at)) {
    clearRecord(businessId, store)
    return null
  }
  return at
}

function writeRecord(
  businessId: string,
  store: Store | null,
  now: number,
): void {
  if (!store) return
  try {
    store.setItem(analyticsBriefPromptKey(businessId), new Date(now).toISOString())
  } catch {
    // A full or unavailable storage must not break the page.
  }
}

/** Downloading and dismissing both start the same seven-day quiet period. */
export function recordBriefDownloaded(businessId: string, store: Store | null = defaultStore(), now = Date.now()): void {
  writeRecord(businessId, store, now)
}

export function recordBriefDismissed(businessId: string, store: Store | null = defaultStore(), now = Date.now()): void {
  writeRecord(businessId, store, now)
}

function clearRecord(businessId: string, store: Store | null): void {
  if (!store) return
  try {
    store.removeItem(analyticsBriefPromptKey(businessId))
  } catch {
    // Nothing to do.
  }
}

/**
 * The signals the modal is allowed to interrupt for: any rage click, five or
 * more dead clicks, a page that ends 40%+ of its visits, or a funnel step that
 * loses 30%+ of a real sample.
 */
export function hasSevereAnalyticsSignal({
  summary,
  funnel,
}: {
  summary: ProductSummary
  funnel: ProductFunnel
}): boolean {
  if (summary.engagement.rageClicks > 0) return true
  if (summary.engagement.deadClicks >= SEVERE_DEAD_CLICKS) return true
  for (const page of summary.topPages) {
    if (page.views <= 0 || page.exits < SEVERE_EXIT_MIN_EXITS) continue
    if (page.exits / page.views >= SEVERE_EXIT_RATE) return true
  }
  for (let index = 1; index < funnel.steps.length; index += 1) {
    const previous = funnel.steps[index - 1]
    const step = funnel.steps[index]
    if (previous.reached < SEVERE_FUNNEL_MIN_REACHED) continue
    if (step.dropOffRate >= SEVERE_FUNNEL_DROP) return true
  }
  return false
}

export function shouldPromptAnalyticsBrief(input: {
  summary: ProductSummary
  funnel: ProductFunnel
  retention?: ProductRetention | null
  lastPromptedAt?: number | null
  now?: number
}): boolean {
  const { summary, funnel } = input
  const now = input.now ?? Date.now()
  if (summary.sessions <= 0 || summary.totalEvents <= 0) return false
  if (!hasSevereAnalyticsSignal({ summary, funnel })) return false
  if (input.lastPromptedAt && now - input.lastPromptedAt < ANALYTICS_BRIEF_COOLDOWN_MS) return false
  return true
}
