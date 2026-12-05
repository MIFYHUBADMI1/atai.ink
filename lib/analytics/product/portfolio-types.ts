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
