import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"

import { analyticsIssues } from "./analytics-fix-brief"

/**
 * When to offer the analytics fix brief.
 *
 * The prompt is a nudge, not a notification: it appears only when the window
 * has real traffic and something worth fixing, and then stays quiet for a week
 * whether the founder dismissed it or downloaded it. Both paths write the same
 * record, so one cannot leave the other's timer half-reset.
 */

export const ANALYTICS_BRIEF_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

export type AnalyticsBriefPromptAction = "dismissed" | "downloaded"

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

function defaultStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null
  } catch {
    return null
  }
}

/** One record per business (the analytics endpoint names it). */
export function analyticsBriefPromptKey(scope: string): string {
  return `atai:analytics-brief:${scope}`
}

export function readAnalyticsBriefPrompt(scope: string, store: Store | null = defaultStore()): number | null {
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(analyticsBriefPromptKey(scope))
  } catch {
    return null
  }
  if (!raw) return null

  let parsed: { at?: unknown; action?: unknown }
  try {
    parsed = JSON.parse(raw) as { at?: unknown; action?: unknown }
  } catch {
    clearRecord(scope, store)
    return null
  }
  if (typeof parsed.at !== "number") {
    clearRecord(scope, store)
    return null
  }
  return parsed.at
}

/** Dismissing and downloading both start the same seven-day quiet period. */
export function recordAnalyticsBriefPrompt(
  scope: string,
  action: AnalyticsBriefPromptAction,
  store: Store | null = defaultStore(),
  now = Date.now(),
): void {
  if (!store) return
  try {
    store.setItem(analyticsBriefPromptKey(scope), JSON.stringify({ at: now, action }))
  } catch {
    // A full or unavailable storage must not break the page.
  }
}

function clearRecord(scope: string, store: Store | null): void {
  if (!store) return
  try {
    store.removeItem(analyticsBriefPromptKey(scope))
  } catch {
    // Nothing to do.
  }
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
  if (analyticsIssues({ summary, funnel, retention: input.retention }).length === 0) return false
  if (input.lastPromptedAt && now - input.lastPromptedAt < ANALYTICS_BRIEF_COOLDOWN_MS) return false
  return true
}
