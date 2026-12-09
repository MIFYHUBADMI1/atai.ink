import type { ProductComparison } from "./insights"
import type { ProductSummary } from "./summary"

/**
 * Portfolio analytics — shared shapes.
 *
 * Kept free of `server-only` so the client components that render the
 * portfolio report can import the types without pulling the database layer
 * into the browser bundle.
 */

export interface PortfolioProjectAnalytics {
  projectId: string
  current: ProductSummary
  /** The same window ending one window earlier; empty when no comparison ran. */
  previous: ProductSummary
  /** Null when the caller did not ask for a comparison. */
  comparison: ProductComparison | null
}

export interface PortfolioApplication {
  projectId: string
  name: string
  /** A connected business and an Atai-built app are both applications. */
  kind: "business" | "project"
  /** The application's own analytics surface. */
  href: string
  /** Where this application's browser key is created or checked. */
  keysHref: string
}

/** The numbers compared across selected businesses, independent of the full summary. */
export interface MultiBusinessMetric {
  sessions: number
  visitors: number
  pageViews: number
  totalEvents: number
  conversions: number
  conversionRate: number
  bounceRate: number
  medianSessionMs: number | null
  revenueMinor: number | null
  revenueCurrency: string | null
  /** How many currencies the window recorded; more than one means no total. */
  revenueCurrencies: number
  lastEventAt: number | null
  /** Daily sessions, oldest first, for the selected window. */
  dailySessions: number[]
  sampled: boolean
}

export interface MultiBusinessShare {
  sessions: number
  visitors: number
  pageViews: number
  /** Null when the selected businesses do not share one revenue currency. */
  revenue: number | null
}

export interface MultiBusinessComparisonRow {
  projectId: string
  current: MultiBusinessMetric
  previous: MultiBusinessMetric
  comparison: ProductComparison
  shares: MultiBusinessShare
  /** 1 is the business with the most visits in the selected window. */
  rank: number
}

export interface MultiBusinessComparison {
  windowDays: number
  previousWindowDays: number
  rows: MultiBusinessComparisonRow[]
  /** Aggregate across only the selected businesses, not the whole portfolio. */
  totals: MultiBusinessMetric
  comparison: ProductComparison
  sampled: boolean
  since: number
  until: number
  projectsWithData: number
}
