import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { SeoJourneyDiagnosis } from "@/lib/connected-business/seo-journey"

import { SeoDiagnosisPanel } from "./seo-journey"

const page = (input: {
  path: string
  priority: "high" | "medium" | "low"
  search: "seen" | "not_seen" | "unknown"
  title?: string
}): SeoJourneyDiagnosis["pages"][number] => ({
  path: input.path,
  url: `https://example.com${input.path}`,
  title: input.title ?? null,
  priority: input.priority,
  search: input.search,
  views: 20,
  visitors: 9,
  exits: 5,
  exitRate: 0.5,
  conversionRate: 0.04,
  findings: [],
  observed: ["The page has no meta description."],
  possibleExplanation: "A missing description weakens the search snippet.",
  needsInvestigation: "Compare the snippet with the pages that convert.",
  fix: "Write a description.",
})

const diagnosis: SeoJourneyDiagnosis = {
  available: true,
  biggestBottleneck: "Visitors leave the pricing page before starting a trial.",
  health: {
    score: 30,
    pass: 4,
    fail: 5,
    notObserved: 2,
    pagesCrawled: 6,
    sessions: 12,
    pageViews: 48,
    conversionRate: 0.04,
    sampled: true,
    windowDays: 30,
  },
  analytics: { visitors: 9, exits: 6, exitRate: 0.5 },
  searchVisibility: {
    status: "observed",
    query: "example studio",
    results: [{ title: "Pricing — Example", url: "https://example.com/pricing" }],
    note: "Sampled the first three results.",
    checkedAt: 1_000,
  },
  pages: [
    page({ path: "/pricing", priority: "high", search: "not_seen", title: "Pricing" }),
    page({ path: "/blog/notes", priority: "low", search: "seen", title: "Notes" }),
  ],
  siteWideFindings: [{ id: "title", label: "Title tag", status: "fail", observed: "Missing on 2 pages" }],
  limitations: [],
}

describe("SeoDiagnosisPanel (bento)", () => {
  it("leads with the bottleneck and score, not a wall of numbers", () => {
    const html = renderToStaticMarkup(<SeoDiagnosisPanel diagnosis={diagnosis} />)

    expect(html).toContain("Biggest bottleneck")
    expect(html).toContain("Visitors leave the pricing page before starting a trial.")
    expect(html).toContain("SEO score")
    expect(html).toContain("30")
    expect(html).toContain("/100")
    expect(html).toContain("4 passed")
    expect(html).toContain("5 to improve")
    expect(html).toContain("2 not observed")
    expect(html).toContain("sampled floor")
  })

  it("groups the eleven numbers into four thematic tiles", () => {
    const html = renderToStaticMarkup(<SeoDiagnosisPanel diagnosis={diagnosis} />)

    for (const title of ["Checks", "Crawl &amp; traffic", "Audience", "Conversion"]) {
      expect(html).toContain(title)
    }
    for (const label of ["Pages crawled", "Sessions", "Page views", "Visitors", "Exits", "Exit rate", "Conversion", "Window"]) {
      expect(html).toContain(label)
    }
    expect(html).toContain("50%")
    expect(html).toContain("4%")
    expect(html).toContain("30d")
  })

  it("keeps the search sample as a full-width strip", () => {
    const html = renderToStaticMarkup(<SeoDiagnosisPanel diagnosis={diagnosis} />)
    expect(html).toContain("Search sample")
    expect(html).toContain("Pricing — Example")
    expect(html).toContain("not a rank")
  })

  it("renders pages as cards behind a quick filter with counts", () => {
    const html = renderToStaticMarkup(<SeoDiagnosisPanel diagnosis={diagnosis} />)

    expect(html).toContain("Page-by-page diagnosis")
    expect(html).toContain("All pages")
    expect(html).toContain("Needs work")
    expect(html).toContain("Not in search")
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain("/pricing")
    expect(html).toContain("/blog/notes")
    expect(html).toContain("Site-wide findings")
    expect(html).toContain("Title tag")
  })

  it("still says nothing when no page was measured", () => {
    const html = renderToStaticMarkup(
      <SeoDiagnosisPanel
        diagnosis={{ ...diagnosis, pages: [], siteWideFindings: [], searchVisibility: null, analytics: null, health: null }}
      />,
    )
    expect(html).toContain("No checks have been scored for this window yet.")
    expect(html).toContain("No page-level analytics or page-specific findings are available yet.")
    expect(html).toContain("No search sample was available for this run.")
    expect(html).not.toContain("All pages")
  })
})
