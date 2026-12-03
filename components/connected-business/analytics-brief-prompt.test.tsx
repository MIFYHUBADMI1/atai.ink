import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  AnalyticsBriefHeaderButton,
  AnalyticsIssueList,
  briefBadgeClass,
  briefModalSubtitle,
} from "./analytics-brief-prompt"

describe("fix-brief modal copy", () => {
  it("renders one metadata line and never repeats 'early'", () => {
    const line = briefModalSubtitle({
      site: "study.atai.ink",
      windowDays: 30,
      sessions: 6,
      confidenceLabel: "Early data preview",
    })

    expect(line).toBe("study.atai.ink · 30d window · 6 visits (Early data preview)")
    expect(line.match(/early/gi)).toHaveLength(1)
  })

  it("gives every finding its own pill colour", () => {
    expect(briefBadgeClass("rage_clicks")).toContain("rose")
    expect(briefBadgeClass("dead_clicks")).toContain("amber")
    expect(briefBadgeClass("high_exit")).toContain("orange")
    expect(briefBadgeClass("shallow_scroll")).toContain("slate")
    expect(briefBadgeClass("low_conversion")).toContain("emerald")
  })
})

describe("AnalyticsBriefHeaderButton", () => {
  it("carries the count and the sheen layers that animate it", () => {
    const html = renderToStaticMarkup(<AnalyticsBriefHeaderButton issueCount={8} onOpen={() => {}} />)

    expect(html).toContain("Download Fix Brief")
    expect(html).toContain("brief-sheen")
    expect(html).toContain("brief-spark")
    expect(html).toContain(">8<")
    expect(html).toContain("8 issues found in this window")
  })
})

describe("AnalyticsIssueList", () => {
  const issues = [
    {
      kind: "rage_clicks" as const,
      badge: "RAGE",
      metric: "7×",
      path: "/troubleshooting/layout-breaks-on-mobile-with-a-very-long-slug-that-cannot-fit",
      title: 'Rage clicks on "Try again"',
      evidence: "7 presses.",
      meaning: "It looks broken.",
      fix: "Fix it.",
      weight: 7,
    },
  ]

  it("keeps the count visible and truncates the path instead of widening the dialog", () => {
    const html = renderToStaticMarkup(<AnalyticsIssueList issues={issues} />)

    expect(html).toContain("7×")
    expect(html).toContain("RAGE")
    expect(html).toContain("truncate")
    expect(html).toContain('title="/troubleshooting/layout-breaks-on-mobile-with-a-very-long-slug-that-cannot-fit"')
    expect(html).toContain('title="Rage clicks on &quot;Try again&quot;"')
    expect(html).not.toMatch(/w-\[\d+px\]/)
  })
})
