import { describe, expect, it } from "vitest"

import type { ProductFunnel } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"

import { analyticsFixBriefFilename, analyticsIssues, buildAnalyticsFixBrief } from "./analytics-fix-brief"

function summaryWith(overrides: Partial<ProductSummary> = {}): ProductSummary {
  const base = emptyProductSummary(30)
  return {
    ...base,
    sessions: 40,
    visitors: 30,
    totalEvents: 120,
    pageViews: 90,
    bounceRate: 0.35,
    conversionRate: 0.1,
    medianSessionMs: 42_000,
    ...overrides,
  }
}

const quietFunnel: ProductFunnel = {
  steps: [
    { index: 0, label: "page:/", reached: 40, conversionRate: 1, dropped: 0, dropOffRate: 0 },
    { index: 1, label: "event:signup", reached: 30, conversionRate: 0.75, dropped: 10, dropOffRate: 0.25 },
  ],
  overallConversionRate: 0.75,
  scope: "session",
  sampled: false,
}

const leakyFunnel: ProductFunnel = {
  steps: [
    { index: 0, label: "page:/", reached: 40, conversionRate: 1, dropped: 0, dropOffRate: 0 },
    { index: 1, label: "page:/checkout", reached: 12, conversionRate: 0.3, dropped: 28, dropOffRate: 0.7 },
  ],
  overallConversionRate: 0.3,
  scope: "session",
  sampled: false,
}

describe("analyticsIssues", () => {
  it("finds nothing in a window with no events", () => {
    expect(analyticsIssues({ summary: emptyProductSummary(30), funnel: quietFunnel })).toEqual([])
  })

  it("raises rage and dead clicks with their page and count", () => {
    const summary = summaryWith({
      engagement: {
        ...emptyProductSummary(30).engagement,
        rageClicks: 5,
        deadClicks: 2,
        topRageTargets: [{ label: "Try again", path: "/checkout", count: 5 }],
        topDeadTargets: [{ label: "div", path: "/", count: 2 }],
      },
    })

    const issues = analyticsIssues({ summary, funnel: quietFunnel })
    const rage = issues.find((issue) => issue.kind === "rage_clicks")
    const dead = issues.find((issue) => issue.kind === "dead_clicks")

    expect(rage).toMatchObject({ path: "/checkout", weight: 5 })
    expect(rage?.evidence).toContain("5 rage clicks")
    expect(dead).toMatchObject({ path: "/", weight: 2 })
    expect(dead?.evidence).toContain("2 dead clicks")
  })

  it("counts a page as a leak only with volume and a majority leaving", () => {
    const leaky = summaryWith({
      topPages: [{ path: "/pricing", views: 10, visitors: 8, exits: 6 }],
    })
    const quiet = summaryWith({
      topPages: [
        { path: "/pricing", views: 10, visitors: 8, exits: 4 },
        { path: "/blog", views: 40, visitors: 30, exits: 2 },
      ],
    })

    expect(analyticsIssues({ summary: leaky, funnel: quietFunnel }).map((issue) => issue.kind)).toContain("high_exit")
    expect(analyticsIssues({ summary: quiet, funnel: quietFunnel })).toEqual([])
  })

  it("raises the worst funnel drop and ignores a thin step", () => {
    const wide = analyticsIssues({ summary: summaryWith(), funnel: leakyFunnel })
    expect(wide.map((issue) => issue.kind)).toEqual(["funnel_dropoff"])
    expect(wide[0].evidence).toContain("28 sessions of 40")
    expect(wide[0].evidence).toContain("70%")

    const thin: ProductFunnel = {
      ...leakyFunnel,
      steps: [
        { index: 0, label: "page:/", reached: 4, conversionRate: 1, dropped: 0, dropOffRate: 0 },
        { index: 1, label: "page:/checkout", reached: 1, conversionRate: 0.25, dropped: 3, dropOffRate: 0.75 },
      ],
    }
    expect(analyticsIssues({ summary: summaryWith(), funnel: thin })).toEqual([])
  })

  it("orders by the traffic each issue touches", () => {
    const summary = summaryWith({
      engagement: {
        ...emptyProductSummary(30).engagement,
        rageClicks: 2,
        deadClicks: 9,
        topRageTargets: [{ label: "Save", path: "/settings", count: 2 }],
        topDeadTargets: [{ label: "img", path: "/", count: 9 }],
      },
      topPages: [{ path: "/pricing", views: 10, visitors: 8, exits: 5 }],
    })

    const kinds = analyticsIssues({ summary, funnel: quietFunnel }).map((issue) => issue.kind)
    expect(kinds[0]).toBe("dead_clicks")
    expect(kinds).toContain("rage_clicks")
    expect(kinds).toContain("high_exit")
  })
})

describe("buildAnalyticsFixBrief", () => {
  const input = {
    businessName: "Acme",
    hostname: "https://shop.example.com",
    windowDays: 30,
    summary: summaryWith({
      engagement: {
        ...emptyProductSummary(30).engagement,
        rageClicks: 5,
        topRageTargets: [{ label: "Try again", path: "/checkout", count: 5 }],
      },
    }),
    funnel: leakyFunnel,
    generatedAt: 1_700_000_000_000,
  }

  it("opens with the coding agent guardrails, before any evidence", () => {
    const brief = buildAnalyticsFixBrief(input)
    const guardrails = brief.indexOf("## Coding Agent Guardrails")
    expect(brief.startsWith("# Analytics fix brief — shop.example.com")).toBe(true)
    expect(guardrails).toBeGreaterThan(0)
    expect(guardrails).toBeLessThan(brief.indexOf("## What the data says"))
    expect(guardrails).toBeLessThan(brief.indexOf("## Issues to fix"))
  })

  it("forbids auth, schema, billing and analytics changes", () => {
    const brief = buildAnalyticsFixBrief(input)
    expect(brief).toContain("authentication")
    expect(brief).toContain("database schemas, migrations")
    expect(brief).toContain("billing, credits, pricing")
    expect(brief).toContain("analytics collection")
    expect(brief).toContain("stop and report it instead of making the change")
  })

  it("carries the evidence, the fixes and the provenance", () => {
    const brief = buildAnalyticsFixBrief(input)
    expect(brief).toContain("5 rage clicks on Try again at /checkout")
    expect(brief).toContain("did not reach")
    expect(brief).toContain("## Verification")
    expect(brief).toContain("No model call, no credits")
  })

  it("names the file after the host and the day", () => {
    expect(analyticsFixBriefFilename("https://shop.example.com", 1_700_000_000_000)).toBe(
      "analytics-fix-brief-shop.example.com-2023-11-14.md",
    )
    expect(analyticsFixBriefFilename(null, 1_700_000_000_000)).toBe("analytics-fix-brief-site-2023-11-14.md")
  })
})
