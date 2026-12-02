import { describe, expect, it } from "vitest"

import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"

import {
  analyticsFixBriefFilename,
  analyticsIssues,
  buildAnalyticsFixBrief,
  isUtilityPath,
} from "./analytics-fix-brief"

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

  it("counts a page as a leak at 40% of its views, with volume behind it", () => {
    const leaky = summaryWith({
      topPages: [{ path: "/pricing", views: 10, visitors: 8, exits: 4 }],
    })
    const quiet = summaryWith({
      topPages: [
        { path: "/pricing", views: 10, visitors: 8, exits: 3 },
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

  it("ranks a retry loop above a dead click with more presses", () => {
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

    const issues = analyticsIssues({ summary, funnel: quietFunnel })
    const kinds = issues.map((issue) => issue.kind)
    // Rage clicks are the strongest pain signal even with fewer presses.
    expect(kinds[0]).toBe("rage_clicks")
    expect(kinds[1]).toBe("dead_clicks")
    expect(kinds).toContain("high_exit")
    expect(issues[0].badge).toBe("RAGE")
    expect(issues[0].metric).toBe("2×")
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

describe("issues from the rest of the window", () => {
  it("raises a form that most starters leave", () => {
    const summary = summaryWith({
      forms: [{ id: "checkout", started: 10, submitted: 3, abandoned: 7, errors: 2, completionRate: 0.3 }],
    })
    const issue = analyticsIssues({ summary, funnel: quietFunnel }).find((item) => item.kind === "form_dropoff")

    expect(issue?.weight).toBe(7)
    expect(issue?.evidence).toContain("10 starts → 3 submitted")
    expect(issue?.evidence).toContain("7 abandons")

    const healthy = summaryWith({
      forms: [{ id: "checkout", started: 10, submitted: 8, abandoned: 2, errors: 0, completionRate: 0.8 }],
    })
    expect(analyticsIssues({ summary: healthy, funnel: quietFunnel })).toEqual([])
  })

  it("raises a page people stop reading early", () => {
    const shallow = summaryWith({
      scroll: { samples: 20, averageDepth: 0.3, byPage: [{ path: "/pricing", samples: 8, averageDepth: 0.2 }] },
    })
    const issue = analyticsIssues({ summary: shallow, funnel: quietFunnel }).find((item) => item.kind === "shallow_scroll")

    expect(issue?.path).toBe("/pricing")
    expect(issue?.evidence).toContain("20% depth")

    const deep = summaryWith({
      scroll: { samples: 20, averageDepth: 0.7, byPage: [{ path: "/pricing", samples: 8, averageDepth: 0.7 }] },
    })
    expect(analyticsIssues({ summary: deep, funnel: quietFunnel })).toEqual([])
  })

  it("raises site-wide bounce only with traffic behind it", () => {
    const bouncy = summaryWith({ sessions: 40, bounceRate: 0.8 })
    expect(analyticsIssues({ summary: bouncy, funnel: quietFunnel }).map((item) => item.kind)).toContain("high_bounce")

    const steady = summaryWith({ sessions: 40, bounceRate: 0.5 })
    expect(analyticsIssues({ summary: steady, funnel: quietFunnel })).toEqual([])
  })

  it("raises a recorded conversion that is rarely reached", () => {
    const rare = summaryWith({
      uniqueConverters: 2,
      conversionRate: 0.01,
      conversions: [{ name: "signup", count: 2, visitors: 2, revenueMinor: 0 }],
    })
    const issue = analyticsIssues({ summary: rare, funnel: quietFunnel }).find((item) => item.kind === "low_conversion")
    expect(issue?.evidence).toContain("2 of 30 visitors converted (1%)")

    // No conversion was ever recorded: silence, not a 0% conversion claim.
    const unrecorded = summaryWith({ uniqueConverters: 0, conversionRate: 0 })
    expect(analyticsIssues({ summary: unrecorded, funnel: quietFunnel })).toEqual([])
  })

  it("raises weak return visits from a real cohort", () => {
    const weak: ProductRetention = {
      unit: "week",
      periods: 2,
      sampled: false,
      cohorts: [{ cohort: "2023-11-06", users: 20, retained: [20, 2] }],
    }
    const issue = analyticsIssues({ summary: summaryWith(), funnel: quietFunnel, retention: weak }).find(
      (item) => item.kind === "weak_retention",
    )
    expect(issue?.evidence).toContain("2 of 20 visitors")

    const strong: ProductRetention = { ...weak, cohorts: [{ cohort: "2023-11-06", users: 20, retained: [20, 12] }] }
    expect(analyticsIssues({ summary: summaryWith(), funnel: quietFunnel, retention: strong })).toEqual([])
  })
})

describe("the brief uses the whole window", () => {
  const rich = {
    businessName: "Acme",
    hostname: "shop.example.com",
    windowDays: 30,
    summary: summaryWith({
      devices: [
        { device: "mobile", sessions: 24 },
        { device: "desktop", sessions: 16 },
      ],
      channels: [
        { channel: "search", sessions: 20 },
        { channel: "direct", sessions: 20 },
      ],
      referrers: [{ host: "instagram.com", sessions: 12 }],
      geo: { countries: [{ name: "United States", sessions: 20, visitors: 15 }], regions: [], cities: [] },
      journeys: [{ steps: ["/", "/pricing", "/checkout"], sessions: 9 }],
      revenue: { byCurrency: [{ currency: "USD", totalMinor: 12000, conversions: 3 }] },
      intent: { averageScore: 42, high: 3, medium: 5, low: 2 },
      sampled: true,
    }),
    funnel: quietFunnel,
  }

  it("carries devices, channels, referrers, journeys and revenue", () => {
    const brief = buildAnalyticsFixBrief(rich)
    expect(brief).toContain("- Devices: mobile 60% · desktop 40%")
    expect(brief).toContain("- Channels: search 50% · direct 50%")
    expect(brief).toContain("- Referrers: instagram.com 12")
    expect(brief).toContain("- Countries: United States 15")
    expect(brief).toContain("## How people move")
    expect(brief).toContain("/ → /pricing → /checkout (9 sessions)")
    expect(brief).toContain("- Revenue: 120.00 USD (3 conversions)")
    expect(brief).toContain("- Intent: 42/100 average")
  })

  it("says when the read was capped", () => {
    expect(buildAnalyticsFixBrief(rich)).toContain("these numbers are a floor, not a total")
  })
})

describe("sample confidence in the brief", () => {
  it("labels an early window and explains a high pages-per-visit", () => {
    const brief = buildAnalyticsFixBrief({
      businessName: "Acme",
      hostname: "shop.example.com",
      windowDays: 30,
      summary: summaryWith({ sessions: 6, pagesPerSession: 9.3, visitors: 2 }),
      funnel: quietFunnel,
      generatedAt: 1_700_000_000_000,
    })

    expect(brief).toContain("## Sample confidence — Early signal (Early sample (6 visits))")
    expect(brief).toContain("High pages/visit (9.3) is likely driven by repeated retries")
    expect(brief).toContain("One visitor can move most of these numbers")
  })

  it("labels a reliable window and points at the funnel", () => {
    const brief = buildAnalyticsFixBrief({
      businessName: "Acme",
      hostname: "shop.example.com",
      windowDays: 30,
      summary: summaryWith({ sessions: 312 }),
      funnel: quietFunnel,
    })

    expect(brief).toContain("## Sample confidence — Statistically reliable (Reliable sample (312 visits))")
    expect(brief).toContain("Prioritise conversion funnel drop-offs and exit rates")
  })

  it("keeps the confidence block above the data and the issues", () => {
    const brief = buildAnalyticsFixBrief({
      businessName: "Acme",
      hostname: "shop.example.com",
      windowDays: 30,
      summary: summaryWith({ sessions: 48 }),
      funnel: quietFunnel,
    })
    const confidence = brief.indexOf("## Sample confidence")
    expect(confidence).toBeGreaterThan(brief.indexOf("## Coding Agent Guardrails"))
    expect(confidence).toBeLessThan(brief.indexOf("## What the data says"))
  })

  it("keeps dead clicks above exit loss even in a reliable window", () => {
    const summary = summaryWith({
      sessions: 400,
      engagement: {
        ...emptyProductSummary(30).engagement,
        deadClicks: 12,
        topDeadTargets: [{ label: "img", path: "/", count: 12 }],
      },
      // Ten exits on twenty views is a 50% leak; the boost puts it above the
      // twelve dead clicks, which it would lose on raw weight alone.
      topPages: [{ path: "/pricing", views: 20, visitors: 18, exits: 10 }],
    })
    const funnel: ProductFunnel = {
      ...quietFunnel,
      steps: [
        { index: 0, label: "page:/", reached: 60, conversionRate: 1, dropped: 0, dropOffRate: 0 },
        { index: 1, label: "page:/checkout", reached: 45, conversionRate: 0.75, dropped: 15, dropOffRate: 0.25 },
      ],
    }

    const kinds = analyticsIssues({ summary, funnel }).map((issue) => issue.kind)
    // The tiers are the policy now: dead clicks outrank an exit leak, and the
    // exit leak still outranks nothing at all.
    expect(kinds[0]).toBe("dead_clicks")
    expect(kinds).toContain("high_exit")
  })

  it("never calls a 0% scroll on an auth page a finding", () => {
    const summary = summaryWith({
      scroll: {
        samples: 12,
        averageDepth: 0.5,
        p50Depth: 0.5,
        p90Depth: 0.9,
        byPage: [
          { path: "/login", samples: 5, averageDepth: 0 },
          { path: "/register", samples: 4, averageDepth: 0.02 },
          { path: "/auth/callback", samples: 3, averageDepth: 0 },
          { path: "/reset-password", samples: 3, averageDepth: 0.1 },
          { path: "/pricing", samples: 6, averageDepth: 0.2 },
        ],
      },
    })

    const issues = analyticsIssues({ summary, funnel: quietFunnel })
    const scrollPaths = issues.filter((issue) => issue.kind === "shallow_scroll").map((issue) => issue.path)

    expect(scrollPaths).toEqual(["/pricing"])
    expect(isUtilityPath("/login")).toBe(true)
    expect(isUtilityPath("/register?next=/pricing")).toBe(true)
    expect(isUtilityPath("/auth/github")).toBe(true)
    expect(isUtilityPath("/pricing")).toBe(false)
  })

  it("puts a shallow marketing-page read last, behind the real friction", () => {
    const summary = summaryWith({
      engagement: {
        ...emptyProductSummary(30).engagement,
        rageClicks: 7,
        topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
      },
      scroll: {
        samples: 10,
        averageDepth: 0.3,
        p50Depth: 0.3,
        p90Depth: 0.6,
        byPage: [{ path: "/", samples: 8, averageDepth: 0.05 }],
      },
      topPages: [{ path: "/courses/1", views: 10, visitors: 8, exits: 5 }],
    })

    const issues = analyticsIssues({ summary, funnel: quietFunnel })
    const kinds = issues.map((issue) => issue.kind)

    expect(kinds[0]).toBe("rage_clicks")
    expect(kinds.indexOf("high_exit")).toBeLessThan(kinds.indexOf("shallow_scroll"))
    expect(issues[0].path).toBe("/troubleshooting/layout-breaks-on-mobile")
    expect(issues[0].metric).toBe("7×")
    const scroll = issues.find((issue) => issue.kind === "shallow_scroll")
    expect(scroll?.badge).toBe("SCROLL")
    expect(scroll?.metric).toBe("5%")
  })
})
