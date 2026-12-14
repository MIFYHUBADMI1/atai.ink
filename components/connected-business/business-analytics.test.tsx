import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import type { ProductComparison, ProductFunnel, ProductRetention, ProductTimelineSession } from "@/lib/analytics/product/insights"
import type { PromotionImpactView } from "@/lib/types/promotions"

import { BusinessAnalyticsView, TrafficDetailCard, referrerLabel } from "./business-analytics"

const summary = {
  ...emptyProductSummary(30),
  sessions: 4,
  visitors: 3,
  pageViews: 10,
  totalEvents: 30,
  bounceRate: 0.25,
  pagesPerSession: 2.5,
  medianPagesPerSession: 3,
  medianSessionMs: 62_000,
  newVisitors: 2,
  returningVisitors: 1,
  uniqueConverters: 1,
  conversionRate: 0.33,
  signals: ["Pricing is where most visits stop."],
  entryPages: [{ path: "/", sessions: 4 }],
  exitPages: [{ path: "/pricing", sessions: 2 }],
  referrerUrls: [{ host: "google.com", url: "https://google.com/search?q=atai", sessions: 2, visitors: 2 }],
  topPages: [{ path: "/", views: 5, visitors: 3, exits: 1 }],
  topClicks: [{ label: "Start free trial", role: "button", path: "/", count: 3 }],
  conversions: [{ name: "purchase", count: 1 }],
  scroll: {
    samples: 3,
    averageDepth: 60,
    p50Depth: 58,
    p90Depth: 90,
    byPage: [{ path: "/", samples: 3, averageDepth: 60 }],
  },
  forms: [{ id: "checkout", started: 2, submitted: 1, abandoned: 1, errors: 0, completionRate: 0.5 }],
  engagement: {
    rageClicks: 2,
    deadClicks: 1,
    topRageTargets: [{ label: "Pay now", path: "/checkout", count: 2 }],
    topDeadTargets: [{ label: "div", path: "/", count: 1 }],
  },
  heatmap: [{ path: "/checkout", xPct: 40, yPct: 60, count: 2 }],
  intent: { averageScore: 70, high: 1, medium: 2, low: 1 },
  revenue: {
    totalMinor: 1999,
    currency: "USD",
    byCurrency: [{ currency: "USD", totalMinor: 1999, conversions: 1 }],
    averageOrderValueMinor: 1999,
  },
}

const comparison: ProductComparison = {
  currentWindowDays: 30,
  previousWindowDays: 30,
  sessions: { current: 4, previous: 2, changePct: 100 },
  visitors: { current: 3, previous: 2, changePct: 50 },
  pageViews: { current: 10, previous: 5, changePct: 100 },
  conversions: { current: 1, previous: 0, changePct: null },
  conversionRate: { current: 0.33, previous: 0, changePct: null },
  revenueMinor: { current: 1999, previous: 0, changePct: null },
  revenueComparable: true,
  revenueCurrency: "USD",
}

const promotionImpact: PromotionImpactView = {
  source: "growth_package",
  packageId: "pkg_seo",
  packageName: "SEO & Visibility",
  purchasedAt: Date.UTC(2026, 10, 4, 12, 0, 0),
  endsAt: Date.UTC(2026, 11, 4, 12, 0, 0),
  active: false,
  days: 30,
  comparison: {
    currentWindowDays: 30,
    previousWindowDays: 30,
    sessions: { current: 100, previous: 8, changePct: 1150 },
    visitors: { current: 80, previous: 6, changePct: 1233.3 },
    pageViews: { current: 300, previous: 20, changePct: 1400 },
    conversions: { current: 10, previous: 1, changePct: 900 },
    conversionRate: { current: 0.125, previous: 0.125, changePct: 0 },
    revenueMinor: { current: 10_000, previous: 1_000, changePct: 900 },
    medianSessionMs: { current: 90_000, previous: 60_000, changePct: 50 },
    bounceRate: { current: 0.3, previous: 0.5, changePct: -40 },
    medianPagesPerSession: { current: 3, previous: 2, changePct: 50 },
    revenueComparable: true,
    revenueCurrency: "USD",
  },
}

const funnel: ProductFunnel = {
  steps: [
    { index: 0, label: "/", reached: 4, conversionRate: 1, dropped: 0, dropOffRate: 0 },
    { index: 1, label: "purchase", reached: 2, conversionRate: 0.5, dropped: 2, dropOffRate: 0.5 },
  ],
  overallConversionRate: 0.5,
  scope: "session",
  sampled: false,
}

const retention: ProductRetention = {
  unit: "week",
  periods: 3,
  cohorts: [{ cohort: "2026-W20", users: 4, retained: [4, 2, 1] }],
  sampled: false,
}

const timeline: ProductTimelineSession[] = [
  {
    sessionId: "s1",
    visitorId: "v1",
    startedAt: Date.UTC(2026, 10, 20, 10, 0),
    endedAt: Date.UTC(2026, 10, 20, 10, 5),
    channel: "paid",
    intentScore: 70,
    events: [
      { name: "page_view", kind: "page_view", path: "/", timestamp: Date.UTC(2026, 10, 20, 10, 0) },
      {
        name: "purchase",
        kind: "conversion",
        path: "/thanks",
        timestamp: Date.UTC(2026, 10, 20, 10, 4),
        revenueMinor: 1999,
        currency: "USD",
      },
    ],
  },
]

function render(overrides: Partial<Parameters<typeof BusinessAnalyticsView>[0]> = {}) {
  return renderToStaticMarkup(
    <BusinessAnalyticsView
      summary={summary}
      comparison={comparison}
      funnel={funnel}
      retention={retention}
      timeline={timeline}
      keysHref="/business/biz_1/settings"
      exportHref="/api/businesses/biz_1/analytics?format=csv"
      {...overrides}
    />,
  )
}

describe("BusinessAnalyticsView", () => {
  it("leads with the comparison, funnel, retention and recent sessions", () => {
    const html = render()

    expect(html).toContain("At a glance")
    expect(html).toContain("+100%")
    expect(html).toContain("more than previous")
    expect(html).toContain("Where they drop off")
    expect(html).toContain("50% of first step")
    expect(html).toContain("Do they come back?")
    expect(html).toContain("Weekly user retention after first visit.")
    expect(html).toContain("Week 20, 2026")
    expect(html).toContain("Recent sessions")
    expect(html).toContain("#s1")
    expect(html).toContain("Nov 20, 2026 • 10:00")
    expect(html).toContain("1 action")
    expect(html).toContain("$19.99")
    expect(html).toContain("Entry, exit and referrers")
    expect(html).toContain("https://google.com/search?q=atai")
    expect(html).toContain("Engagement detail")
    expect(html).toContain("Scroll by page")
    expect(html).toContain("checkout")
    expect(html).toContain("High intent")
    expect(html).toContain("Average intent score 70 out of 100")
    expect(html).toContain("Hottest click zones")
    expect(html).toContain("Export CSV")
    expect(html).not.toContain("Only part of the visit is arriving")
  })

  it("renders the executive dashboard sections and trend badges", () => {
    const html = render()

    expect(html).toContain("Traffic over time")
    expect(html).toContain("Where visits come from")
    expect(html).toContain("Busiest pages")
    expect(html).toContain("Most pressed elements")
    expect(html).toContain("Revenue and conversions")
    expect(html).toContain("Audience and paths")
    expect(html).toContain("What this means")
    expect(html).toContain("+100%")
    expect(html).toContain("First data")
  })

  it("shows visitor countries on the map and in the ranked list", () => {
    const html = render({
      summary: {
        ...summary,
        visitors: 20,
        geo: {
          countries: [
            { name: "US", sessions: 12, visitors: 10 },
            { name: "GB", sessions: 8, visitors: 6 },
            { name: "DE", sessions: 5, visitors: 4 },
          ],
          regions: [],
          cities: [],
        },
      },
    })

    expect(html).toContain("Where they are")
    expect(html).toContain("World map of visitors by country")
    expect(html).toContain("Top countries")
    expect(html).toContain("United States")
    expect(html).toContain("United Kingdom")
    expect(html).toContain("50%")
  })

  it("keeps every business link inside the business surface", () => {
    const html = render()
    expect(html).not.toContain('href="/project/')
    expect(html).toContain('href="/api/businesses/biz_1/analytics?format=csv"')
  })

  it("explains what is missing when only one page view arrived", () => {
    const html = render({
      summary: {
        ...emptyProductSummary(30),
        sessions: 1,
        visitors: 1,
        pageViews: 1,
        totalEvents: 2,
        topPages: [{ path: "/", views: 1, visitors: 1, exits: 1 }],
        lastEventAt: Date.UTC(2026, 10, 20, 10, 0),
      },
    })

    expect(html).toContain("Only part of the visit is arriving")
    expect(html).toContain("No click has arrived")
    expect(html).toContain("shared layout")
    expect(html).toContain("window.ataiAnalytics.pageview()")
    expect(html).toContain("Check the browser key")
  })

  it("describes what the page measures when there is no data", () => {
    const html = render({ summary: emptyProductSummary(30) })

    expect(html).toContain("No visits recorded yet")
    expect(html).toContain("What this page will show")
    expect(html).toContain("Create a browser key")
    expect(html).not.toContain("Where they drop off")
    expect(html).not.toContain("Traffic over time")
  })

  it("renders entry and exit pages as ranked progress rows with a count and share", () => {
    const html = render({
      summary: {
        ...summary,
        entryPages: [
          { path: "/", sessions: 3 },
          { path: "/pricing", sessions: 1 },
        ],
        exitPages: [
          { path: "/pricing", sessions: 2 },
          { path: "/checkout/success", sessions: 2 },
        ],
      },
    })

    expect(html).toContain("Entry pages")
    expect(html).toContain("Exit pages")
    expect(html).toContain("width:75%")
    expect(html).toContain("width:25%")
    expect(html).toContain("3")
    expect(html).toContain("75%")
    expect(html).toContain("25%")
    expect(html).toContain("50%")
    // the full path is available on hover even when the row truncates it
    expect(html).toContain('title="/checkout/success"')
    expect(html).toContain("from-emerald-500/25")
    // Exit rows shade by severity: half the visits ending here is a bottleneck, so it is rose.
    expect(html).toContain("from-rose-500/25")
  })

  it("shows a styled empty state when no external referrer was recorded", () => {
    const html = render({ summary: { ...summary, referrerUrls: [] } })

    expect(html).toContain("Referrer addresses")
    expect(html).toContain("No external referrers")
    expect(html).toContain("Visitors arrived directly or from untracked sources")
    expect(html).not.toContain("No external referrer was recorded.")
  })

  it("shows each referrer with a domain mark and its full address", () => {
    const html = render({
      summary: {
        ...summary,
        referrerUrls: [
          { host: "google.com", url: "https://google.com/search?q=atai", sessions: 3, visitors: 3 },
          { host: "news.ycombinator.com", url: "https://news.ycombinator.com/item?id=1", sessions: 1, visitors: 1 },
        ],
      },
    })

    expect(html).toContain("https://google.com/search?q=atai")
    expect(html).toContain('title="https://news.ycombinator.com/item?id=1"')
    expect(html).toContain(">google.com/search?q=atai<")
    expect(html).not.toContain(">https://google.com")
    expect(html).toContain("75%")
    expect(html).toContain("from-sky-500/20")
  })

  it("summarises each card and shades the worst exit", () => {
    const html = render()

    expect(html).toContain("4 entries")
    expect(html).toContain("top 100%")
    expect(html).toContain("2 exits")
    expect(html).toContain("2 referred visits")
    expect(html).toContain("Direct / untracked visits excluded")
    // A page that ends every visit is the bottleneck, so the row is rose.
    expect(html).toContain("from-rose-500/25")
  })

  it("shades exit rows by share: the bottleneck is rose, the rest amber", () => {
    const html = render({
      summary: {
        ...summary,
        exitPages: [
          { path: "/checkout", sessions: 6 },
          { path: "/pricing", sessions: 3 },
          { path: "/about", sessions: 1 },
        ],
      },
    })

    expect(html).toContain("from-rose-500/25")
    expect(html).toContain("from-amber-500/25")
    expect(html).not.toContain("bg-slate-500/10")
  })

  it("sizes every row against the whole card, not the biggest row", () => {
    const html = render({
      summary: {
        ...summary,
        entryPages: [
          { path: "/", sessions: 3 },
          { path: "/pricing", sessions: 2 },
        ],
      },
    })

    expect(html).toContain("5 entries")
    expect(html).toContain("top 60%")
    expect(html).toContain("width:60%")
    expect(html).toContain("width:40%")
  })
})

describe("sample confidence note", () => {
  it("frames a tiny window as a calm early data preview in a soft info box", () => {
    const html = render({ summary: { ...summary, sessions: 8, pagesPerSession: 8.6 } })

    expect(html).toContain("Early data preview")
    expect(html).toContain("8 visits")
    expect(html).toContain("Traffic volume is still low")
    expect(html).toContain("Check back after more visits")
    expect(html).not.toContain("High pages/visit (8.6)")
    expect(html).not.toContain("one visitor can move")
    expect(html).toContain("border-sky-500/20")
    expect(html).not.toContain("border-amber-500/30")
  })

  it("uses a neutral info box for a directional window", () => {
    const html = render({ summary: { ...summary, sessions: 48 } })

    expect(html).toContain("Directional trends")
    expect(html).not.toContain("border-sky-500/20")
  })

  it("hides the note once the sample is reliable", () => {
    const html = render({ summary: { ...summary, sessions: 250 } })

    expect(html).not.toContain("Early data preview")
    expect(html).not.toContain("Directional trends")
    expect(html).not.toContain("Statistically reliable")
  })
})

describe("At a glance cards — large numbers stay readable", () => {
  it("uses compact counts and money instead of raw digits", () => {
    const html = render({
      summary: {
        ...summary,
        sessions: 5_600_000,
        visitors: 4_500_000,
        pageViews: 12_800_000,
        totalEvents: 31_000_000,
        newVisitors: 3_700_000,
        returningVisitors: 800_000,
        revenue: {
          totalMinor: 289_000_000,
          currency: "USD",
          byCurrency: [{ currency: "USD", totalMinor: 289_000_000, conversions: 12_000 }],
          averageOrderValueMinor: 24_083,
        },
      },
      comparison: {
        ...comparison,
        sessions: { current: 5_600_000, previous: 4_500_000, changePct: 24.4 },
        visitors: { current: 4_500_000, previous: 3_700_000, changePct: 21.6 },
        pageViews: { current: 12_800_000, previous: 9_700_000, changePct: 31.9 },
      },
    })

    expect(html).toContain("5.6M+")
    expect(html).toContain("4.5M+")
    expect(html).toContain("12.8M+")
    expect(html).toContain("$2.89M")
    expect(html).not.toContain(">5600000<")
    expect(html).not.toContain(">12800000<")
  })
})

describe("At a glance cards", () => {
  it("gives the eight cards one anatomy and reads the median, not a duplicate average", () => {
    const html = render()

    expect(html).toContain("Median visit")
    expect(html).toContain("Leave after one page")
    expect(html).toContain("Median pages / visit")
    expect(html).toContain("avg 2.5")
    expect(html).toContain(">3<")
    expect(html).toContain("of 4 visits")
    expect(html).toContain("Revenue")
  })

  it("draws daily bars for the three series and leaves no empty chart space behind", () => {
    const html = render({
      summary: {
        ...summary,
        daily: [
          { date: "2026-11-28", pageViews: 4, events: 8, sessions: 2, visitors: 2 },
          { date: "2026-11-30", pageViews: 6, events: 10, sessions: 2, visitors: 1 },
        ],
      },
    })

    // Three cards (visits, visitors, page views) draw a 30-column series each.
    expect(html.match(/rounded-\[2px\]/g)?.length).toBe(90)
    // The two quiet days between the recorded ones stay visible as muted ticks.
    expect(html).toContain("var(--muted-foreground)")
  })
})

describe("promotion impact", () => {
  it("shows the increase and the baseline value on the headline and the card", () => {
    const html = render({
      summary: { ...summary, sessions: 100, visitors: 80, pageViews: 300 },
      comparison: promotionImpact.comparison,
      promotionImpact,
    })

    expect(html).toContain("Promotion impact")
    expect(html).toContain("+1,150%")
    expect(html).toContain("from 8")
    expect(html).toContain("Baseline fixed")
    expect(html).toContain("4 Nov 2026")
    expect(html).toContain("still measuring")
  })

  it("shows a decrease as a negative delta against the same baseline", () => {
    const declined = {
      ...promotionImpact,
      comparison: {
        ...promotionImpact.comparison,
        sessions: { current: 3, previous: 8, changePct: -62.5 },
      },
    }
    const html = render({
      summary: { ...summary, sessions: 3 },
      comparison: declined.comparison,
      promotionImpact: declined,
    })

    expect(html).toContain("−62.5%")
    expect(html).toContain("from 8")
  })

  it("says there is no baseline instead of inventing a percentage from zero", () => {
    const noBaseline = {
      ...promotionImpact,
      comparison: {
        ...promotionImpact.comparison,
        sessions: { current: 8, previous: 0, changePct: null },
      },
    }
    const html = render({
      summary: { ...summary, sessions: 8 },
      comparison: noBaseline.comparison,
      promotionImpact: noBaseline,
    })

    expect(html).toContain("First data")
    expect(html).not.toContain("from 0")
  })

  it("keeps the impact visible when the current window has no visits", () => {
    const stopped = {
      ...promotionImpact,
      comparison: {
        ...promotionImpact.comparison,
        sessions: { current: 0, previous: 8, changePct: -100 },
      },
    }
    const html = render({
      summary: { ...summary, sessions: 0 },
      comparison: stopped.comparison,
      promotionImpact: stopped,
    })

    expect(html).toContain("Promotion impact")
    expect(html).toContain("−100%")
    expect(html).not.toContain("No analytics yet")
  })
})

describe("referrerLabel", () => {
  it("strips the scheme and a leading www but keeps the path", () => {
    expect(referrerLabel("https://www.atai.ink/pricing?utm=1")).toBe("atai.ink/pricing?utm=1")
    expect(referrerLabel("http://google.com/")).toBe("google.com/")
    expect(referrerLabel("news.ycombinator.com/item?id=1")).toBe("news.ycombinator.com/item?id=1")
  })
})

describe("TrafficDetailCard", () => {
  const traffic = (overrides: Record<string, unknown> = {}) => ({ ...summary, ...overrides }) as never

  it("lays the three lists side by side on desktop and stacks them on a phone", () => {
    const html = renderToStaticMarkup(<TrafficDetailCard summary={traffic()} />)
    expect(html).toContain("md:grid-cols-2")
    expect(html).toContain("lg:grid-cols-3")
  })

  it("says a list is empty instead of drawing an empty card", () => {
    const html = renderToStaticMarkup(<TrafficDetailCard summary={traffic({ entryPages: [], exitPages: [] })} />)
    expect(html).toContain("No entry page was recorded in this window.")
    expect(html).toContain("No exit page was recorded in this window.")
    expect(html).toContain("0 entries")
  })

  it("does not show a referrer total when there is nothing to total", () => {
    const html = renderToStaticMarkup(<TrafficDetailCard summary={traffic({ referrerUrls: [] })} />)
    expect(html).not.toContain("0 referred visits")
    expect(html).toContain("No external referrers")
  })

  it("gives every row a hover tooltip with the full address", () => {
    const html = renderToStaticMarkup(
      <TrafficDetailCard
        summary={traffic({
          entryPages: [{ path: "/blog/a-very-long-post-title-that-will-not-fit", sessions: 3 }],
          referrerUrls: [{ host: "x.com", url: "https://x.com/atai_ink/status/1", sessions: 1, visitors: 1 }],
        })}
      />,
    )
    expect(html).toContain('title="/blog/a-very-long-post-title-that-will-not-fit"')
    expect(html).toContain('title="https://x.com/atai_ink/status/1"')
  })
})
