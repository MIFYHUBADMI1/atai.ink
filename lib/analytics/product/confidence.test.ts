import { describe, expect, it } from "vitest"

import {
  confidenceFor,
  confidenceView,
  CONFIDENCE_BANNER_MAX_VISITS,
  EARLY_SAMPLE_MAX_VISITS,
  RELIABLE_SAMPLE_MIN_VISITS,
  showConfidenceBanner,
} from "./confidence"
import { emptyProductSummary, type ProductSummary } from "./summary"

function summaryWith(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return { ...emptyProductSummary(30), ...overrides }
}

describe("confidenceFor", () => {
  it("calls a small window an early signal", () => {
    expect(confidenceFor(0)).toBe("early")
    expect(confidenceFor(EARLY_SAMPLE_MAX_VISITS)).toBe("early")
  })

  it("calls a mid-size window directional", () => {
    expect(confidenceFor(EARLY_SAMPLE_MAX_VISITS + 1)).toBe("directional")
    expect(confidenceFor(RELIABLE_SAMPLE_MIN_VISITS - 1)).toBe("directional")
  })

  it("calls a large window reliable", () => {
    expect(confidenceFor(RELIABLE_SAMPLE_MIN_VISITS)).toBe("reliable")
    expect(confidenceFor(1_200)).toBe("reliable")
  })
})

describe("confidenceView", () => {
  it("names the sample and explains the limit without sounding like an error", () => {
    const view = confidenceView(summaryWith({ sessions: 6 }))
    expect(view.level).toBe("early")
    expect(view.label).toBe("Early data preview")
    expect(view.headline).toBe("6 visits")
    expect(view.detail).toContain("Traffic volume is still low")
    expect(view.detail).toContain("Check back after more visits")
  })

  it("explains a high pages-per-visit as a possible retry pattern, not a certainty", () => {
    const view = confidenceView(summaryWith({ sessions: 6, pagesPerSession: 9.3 }))
    expect(view.caveats.join(" ")).toContain("High pages/visit (9.3) can come from repeated retries")
  })

  it("warns that one visitor can move a tiny window", () => {
    expect(confidenceView(summaryWith({ sessions: 3 })).caveats.join(" ")).toContain("one visitor can move most of these numbers")
    expect(confidenceView(summaryWith({ sessions: 20 })).caveats.join(" ")).not.toContain("one visitor can move")
  })

  it("frames a directional window and a reliable one differently", () => {
    const directional = confidenceView(summaryWith({ sessions: 48 }))
    expect(directional.label).toBe("Directional trends")
    expect(directional.detail).toContain("Severe friction and high-exit pages")

    const reliable = confidenceView(summaryWith({ sessions: 312 }))
    expect(reliable.label).toBe("Statistically reliable")
    expect(reliable.detail).toContain("conversion funnel drop-offs and exit rates")
  })
})

describe("showConfidenceBanner", () => {
  it("shows the note only while the sample is still forming", () => {
    expect(showConfidenceBanner(8)).toBe(true)
    expect(showConfidenceBanner(CONFIDENCE_BANNER_MAX_VISITS)).toBe(true)
    expect(showConfidenceBanner(CONFIDENCE_BANNER_MAX_VISITS + 1)).toBe(false)
    expect(showConfidenceBanner(1_000)).toBe(false)
    expect(CONFIDENCE_BANNER_MAX_VISITS).toBe(RELIABLE_SAMPLE_MIN_VISITS - 1)
  })
})
