import type { ProductSummary } from "@/lib/analytics/product/summary"

/** The only model the Analytics Team may answer with, deployment-wide. */
export const ANALYTICS_CHAT_MODEL = "openrouter/free"

/** Flat price of one Analytics Team message. */
export const ANALYTICS_CHAT_CREDITS = 20

export interface AnalyticsStarterQuestion {
  id: string
  question: string
}

/**
 * Starter chips are generated from the window on screen, so the first click
 * asks about something this founder actually has: the control people keep
 * pressing, the page that ends visits, the source that works.
 */
export function analyticsStarterQuestions(summary: ProductSummary): AnalyticsStarterQuestion[] {
  const starters: AnalyticsStarterQuestion[] = []

  const rage = summary.engagement.topRageTargets[0]
  if (rage) {
    starters.push({
      id: "rage",
      question: `Why does “${rage.label}” keep getting pressed on ${rage.path}?`,
    })
  }

  const exit = [...summary.topPages].filter((page) => page.exits > 0).sort((a, b) => b.exits - a.exits)[0]
  if (exit) {
    starters.push({ id: "exit", question: `Why do visits end on ${exit.path}?` })
  }

  const referrer = summary.referrerUrls[0]
  if (referrer) {
    starters.push({ id: "sources", question: "Where do my visits come from, and which source is working?" })
  }

  starters.push({ id: "meaning", question: "What do these numbers actually mean?" })

  const fallbacks: AnalyticsStarterQuestion[] = [
    { id: "first-fix", question: "Which page should I fix first?" },
    { id: "sample", question: "Is my sample big enough to trust these numbers?" },
  ]
  for (const fallback of fallbacks) {
    if (starters.length >= 3) break
    if (!starters.some((starter) => starter.id === fallback.id)) starters.push(fallback)
  }

  return starters.slice(0, 4)
}

/** The pill in the drawer header: the site and the window it is reading. */
export function analyticsTeamSnapshotLabel(hostname: string | null | undefined, windowDays: number): string {
  const site = hostname?.trim() || "this site"
  return `${site} · ${windowDays}d`
}
