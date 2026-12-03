import type { ProductSummary } from "./summary"

/**
 * How much trust a window deserves.
 *
 * Six visits with 9.3 pages per visit is not exploration — it is usually one
 * person retrying a broken action. The page and the brief say so instead of
 * presenting a handful of sessions as a trend.
 */

export type AnalyticsConfidence = "early" | "directional" | "reliable"

/** Fewer visits than this cannot carry a trend. */
export const EARLY_SAMPLE_MAX_VISITS = 29
/** From here a rate holds its shape between windows. */
export const RELIABLE_SAMPLE_MIN_VISITS = 201
/**
 * The confidence note is useful while the sample is still forming. Once the
 * window is reliable, the note is noise — hide it instead of telling a founder
 * with steady traffic that their numbers are too small.
 */
export const CONFIDENCE_BANNER_MAX_VISITS = RELIABLE_SAMPLE_MIN_VISITS - 1

export function showConfidenceBanner(visits: number): boolean {
  return Number.isFinite(visits) && visits <= CONFIDENCE_BANNER_MAX_VISITS
}

export interface ConfidenceView {
  level: AnalyticsConfidence
  /** Short pill label. */
  label: string
  /** The sample and its size, in the founder's words. */
  headline: string
  detail: string
  caveats: string[]
}

export function confidenceFor(visits: number): AnalyticsConfidence {
  if (!Number.isFinite(visits) || visits <= EARLY_SAMPLE_MAX_VISITS) return "early"
  if (visits >= RELIABLE_SAMPLE_MIN_VISITS) return "reliable"
  return "directional"
}

export function confidenceView(summary: ProductSummary): ConfidenceView {
  const visits = Math.max(0, Math.round(summary.sessions))
  const level = confidenceFor(visits)
  const sample = `${visits} visit${visits === 1 ? "" : "s"}`

  if (level === "early") {
    const caveats: string[] = []
    if (summary.pagesPerSession >= 5) {
      caveats.push(
        `High pages/visit (${summary.pagesPerSession.toFixed(1)}) can come from repeated retries rather than organic exploration.`,
      )
    }
    if (visits <= 10) {
      caveats.push("With this few visits, one visitor can move most of these numbers.")
    }
    return {
      level,
      label: "Early data preview",
      headline: sample,
      detail:
        "Traffic volume is still low, so percentages and averages may fluctuate as new sessions come in. Check back after more visits for stronger trends.",
      caveats,
    }
  }

  if (level === "directional") {
    return {
      level,
      label: "Directional trends",
      headline: `Directional sample (${sample})`,
      detail:
        "Rates hold their shape, but one session can still move a page's percentage. Severe friction and high-exit pages are worth acting on now.",
      caveats: [],
    }
  }

  return {
    level,
    label: "Statistically reliable",
    headline: `Reliable sample (${sample})`,
    detail: "Rates are stable enough to act on. Prioritise conversion funnel drop-offs and exit rates.",
    caveats: [],
  }
}
