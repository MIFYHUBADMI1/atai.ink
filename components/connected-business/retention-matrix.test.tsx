import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductRetention } from "@/lib/analytics/product/insights"

import { RetentionMatrix } from "./retention-matrix"

const past: ProductRetention = {
  unit: "week",
  periods: 3,
  sampled: false,
  cohorts: [
    { cohort: "2020-01-06", users: 4, retained: [4, 2, 1] },
    { cohort: "2020-01-13", users: 2, retained: [2, 1, 0] },
  ],
}

function render(retention: ProductRetention) {
  return renderToStaticMarkup(<RetentionMatrix retention={retention} />)
}

describe("RetentionMatrix", () => {
  it("renders the cohort matrix with a view switcher and an average row", () => {
    const html = render(past)

    expect(html).toContain("Do they come back?")
    expect(html).toContain("Weekly user retention after first visit.")
    expect(html).toContain("Heatmap")
    expect(html).toContain("Curve")
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain("Average")
    expect(html).toContain("Jan 6, 2020")
    expect(html).toContain("Jan 13, 2020")
    expect(html).toContain("2 cohorts")
    expect(html).toContain("lucide-user-round")
  })

  it("shows the retention and the returning count on every active tile", () => {
    const html = render(past)

    expect(html).toContain("100%")
    expect(html).toContain("50%")
    expect(html).toContain("25%")
    expect(html).toContain("Jan 6, 2020, Initial visit (P0): 4 of 4 returning visitors (100%)")
    expect(html).toContain("Jan 6, 2020, Week 1 after first visit: 2 of 4 returning visitors (50%)")
  })

  it("uses white text above the half-way mark and keeps zero retention neutral", () => {
    const html = render(past)

    expect(html).toContain("text-white")
    expect(html).toContain("bg-slate-100")
    expect(html).toContain("0%")
  })

  it("marks a period that has not started as pending, never as churn", () => {
    const html = render({
      unit: "week",
      periods: 3,
      sampled: false,
      cohorts: [{ cohort: "2099-01-05", users: 2, retained: [2, 0, 0] }],
    })

    expect(html).toContain("—")
    expect(html).not.toContain("0%")
  })

  it("explains an empty window instead of drawing an empty matrix", () => {
    const html = render({ unit: "week", periods: 3, sampled: false, cohorts: [] })

    expect(html).toContain("No cohorts yet.")
    expect(html).not.toContain("Heatmap")
  })
})
