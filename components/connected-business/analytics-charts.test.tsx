import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductDayStat } from "@/lib/analytics/product/summary"

import { KpiBarSparkline, TrafficTrendChart, dayOverDayChange } from "./analytics-charts"

function day(date: string, pageViews: number, sessions: number, visitors: number): ProductDayStat {
  return { date, pageViews, sessions, visitors, events: pageViews + sessions }
}

describe("dayOverDayChange", () => {
  it("compares the last day with the one before it", () => {
    expect(dayOverDayChange([20, 30])).toBeCloseTo(50, 6)
    expect(dayOverDayChange([40, 20])).toBeCloseTo(-50, 6)
    expect(dayOverDayChange([10, 10])).toBe(0)
  })

  it("returns nothing without two days or without a baseline", () => {
    expect(dayOverDayChange([])).toBeNull()
    expect(dayOverDayChange([7])).toBeNull()
    expect(dayOverDayChange([0, 5])).toBeNull()
  })
})

describe("TrafficTrendChart", () => {
  it("shows the latest day for each series", () => {
    const html = renderToStaticMarkup(
      <TrafficTrendChart daily={[day("2026-11-29", 20, 6, 5), day("2026-11-30", 30, 9, 8)]} />,
    )

    expect(html).toContain("Page views")
    expect(html).toContain("Visits")
    expect(html).toContain("Visitors")
    expect(html).toContain(">30<")
    expect(html).toContain(">9<")
    expect(html).toContain(">8<")
    expect(html).toContain("latest day")
  })

  it("badges the day-over-day change with a direction", () => {
    const up = renderToStaticMarkup(
      <TrafficTrendChart daily={[day("2026-11-29", 20, 6, 5), day("2026-11-30", 30, 9, 8)]} />,
    )
    expect(up).toContain("50%")
    expect(up).toContain("text-emerald-700")

    const down = renderToStaticMarkup(
      <TrafficTrendChart daily={[day("2026-11-29", 40, 12, 10), day("2026-11-30", 20, 6, 5)]} />,
    )
    expect(down).toContain("50%")
    expect(down).toContain("text-rose-700")
  })

  it("hides the badge when there is one day or a zero baseline", () => {
    const oneDay = renderToStaticMarkup(<TrafficTrendChart daily={[day("2026-11-30", 30, 9, 8)]} />)
    expect(oneDay).not.toContain("%")

    const fromZero = renderToStaticMarkup(
      <TrafficTrendChart daily={[day("2026-11-29", 0, 0, 0), day("2026-11-30", 30, 9, 8)]} />,
    )
    expect(fromZero).not.toContain("%")
  })
})

describe("KpiBarSparkline", () => {
  it("draws one bar per day", () => {
    const html = renderToStaticMarkup(<KpiBarSparkline values={[0, 2, 4]} color="var(--primary)" />)
    expect(html.match(/rounded-\[2px\]/g)?.length).toBe(3)
  })

  it("keeps a quiet day as a muted tick", () => {
    const html = renderToStaticMarkup(<KpiBarSparkline values={[0, 3]} />)
    expect(html).toContain("var(--muted-foreground)")
  })

  it("renders nothing when there is no series to draw", () => {
    expect(renderToStaticMarkup(<KpiBarSparkline values={[4]} />)).toBe("")
    expect(renderToStaticMarkup(<KpiBarSparkline values={[]} />)).toBe("")
  })
})
