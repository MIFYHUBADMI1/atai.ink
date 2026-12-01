import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type {
  ProductEngagement,
  ProductFormStat,
  ProductHeatmapCell,
  ProductIntent,
  ProductScrollStat,
} from "@/lib/analytics/product/summary"

import { EngagementBento } from "./engagement-bento"

const scroll: ProductScrollStat = {
  samples: 18,
  averageDepth: 60,
  p50Depth: 58,
  p90Depth: 92,
  byPage: [
    { path: "/", samples: 12, averageDepth: 72 },
    { path: "/pricing", samples: 4, averageDepth: 34 },
    { path: "/blog/a-very-long-post-slug-that-needs-truncating", samples: 2, averageDepth: 8 },
  ],
}

const forms: ProductFormStat[] = [
  { id: "checkout", started: 10, submitted: 4, abandoned: 6, errors: 1, completionRate: 0.4 },
  { id: "newsletter", started: 8, submitted: 7, abandoned: 1, errors: 0, completionRate: 0.875 },
]

const engagement: ProductEngagement = {
  rageClicks: 5,
  deadClicks: 2,
  topRageTargets: [
    { label: "Try again", path: "/checkout", count: 3 },
    { label: "Try again", path: "/signup", count: 2 },
  ],
  topDeadTargets: [{ label: "div", path: "/", count: 2 }],
}

const heatmap: ProductHeatmapCell[] = [
  { path: "/", xPct: 40, yPct: 60, count: 9 },
  { path: "/", xPct: 10, yPct: 20, count: 3 },
  { path: "/pricing", xPct: 50, yPct: 80, count: 5 },
]

const intent: ProductIntent = { averageScore: 27, high: 1, medium: 2, low: 3 }

function render(overrides: Partial<Parameters<typeof EngagementBento>[0]> = {}) {
  return renderToStaticMarkup(
    <EngagementBento scroll={scroll} forms={forms} engagement={engagement} heatmap={heatmap} intent={intent} {...overrides} />,
  )
}

describe("EngagementBento", () => {
  it("lays the five tiles out on a twelve-column grid", () => {
    const html = render()

    expect(html).toContain("lg:grid-cols-12")
    expect(html).toContain("lg:col-span-4")
    expect(html).toContain("lg:col-span-8")
    expect(html).toContain("lg:col-span-6")
    expect(html).toContain("lg:col-span-12")
    expect(html).toContain("Intent")
    expect(html).toContain("Scroll by page")
    expect(html).toContain("Forms")
    expect(html).toContain("Friction")
    expect(html).toContain("Hottest click zones")
  })

  it("draws the intent gauge with the score, status band and the three counts", () => {
    const html = render()

    expect(html).toContain("Average intent score 27 out of 100. Low intent.")
    expect(html).toContain("stroke-dasharray=\"27 100\"")
    expect(html).toContain("Low intent")
    expect(html).toContain("27")
    expect(html).toContain("/ 100")
    expect(html).toContain("High")
    expect(html).toContain("Medium")
    expect(html).toContain("Low")
  })

  it("renders scroll depth bars with semantic thresholds, averages and read counts", () => {
    const html = render()

    expect(html).toContain("width:72%")
    expect(html).toContain("width:34%")
    expect(html).toContain("width:8%")
    expect(html).toContain("from-emerald-400")
    expect(html).toContain("from-amber-400")
    expect(html).toContain("from-rose-400")
    expect(html).toContain("12 reads")
    expect(html).toContain("2 reads")
    expect(html).toContain("72% avg")
    expect(html).toContain('title="/blog/a-very-long-post-slug-that-needs-truncating"')
    expect(html).toContain("average scroll depth 8 percent")
  })

  it("shows the forms table with a completion bar and a high drop-off badge", () => {
    const html = render()

    for (const heading of ["Form", "Start", "Sent", "Left", "Done"]) {
      expect(html).toContain(`>${heading}</th>`)
    }
    expect(html).toContain("40%")
    expect(html).toContain("88%")
    expect(html).toContain("checkout: 40 percent completed")
    expect(html).toContain("High drop-off: 60% of starts left")
    expect(html).not.toContain("High drop-off: 13% of starts left")
  })

  it("groups identical friction targets and sums their counts", () => {
    const html = render()

    expect(html).toContain("rage")
    expect(html).toContain("dead")
    expect(html).toContain('aria-label="Copy Try again"')
    expect(html).toContain('aria-label="Copy div"')
    // two rage targets named "Try again" on different pages become one row of 5
    expect(html).toContain(">5</span>")
    expect(html).toContain(">2</span>")
  })

  it("shows the live page from the hottest click zone and keeps a coordinate tag on every heat spot", () => {
    const html = render({ siteUrl: "https://shop.example.com" })

    expect(html).toContain("Hottest click zones")
    expect(html).toContain("<iframe")
    expect(html).toContain("shop.example.com/?atai_preview=1")
    expect(html).toContain("Heatmap opacity")
    expect(html).toContain("Desktop")
    expect(html).toContain("Mobile")
    expect(html).toContain('data-zone="/-40-60"')
    expect(html).toContain('data-zone="/-10-20"')
    expect(html).toContain("/, X: 40% • Y: 60%, 9 clicks, 75% of page clicks")
    expect(html).toContain("/pricing")
    expect(html).toContain("12 clicks")
  })

  it("falls back to a graceful empty state for every missing metric", () => {
    const html = render({
      scroll: { samples: 0, byPage: [] },
      forms: [],
      engagement: { rageClicks: 0, deadClicks: 0, topRageTargets: [], topDeadTargets: [] },
      heatmap: [],
      intent: { averageScore: 0, high: 0, medium: 0, low: 0 },
    })

    expect(html).toContain("No intent score was recorded in this window.")
    expect(html).toContain("No scroll depth was recorded in this window.")
    expect(html).toContain("No form activity was recorded in this window.")
    expect(html).toContain("No rage or dead clicks were recorded in this window.")
    expect(html).toContain("No click positions were recorded in this window.")
    expect(html).not.toContain("<select")
  })
})
