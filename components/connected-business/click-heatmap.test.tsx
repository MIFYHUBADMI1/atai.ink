import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductHeatmapCell } from "@/lib/analytics/product/summary"

import { ClickHeatmap } from "./click-heatmap"

const cells: ProductHeatmapCell[] = [
  { path: "/", xPct: 40, yPct: 60, count: 9 },
  { path: "/", xPct: 10, yPct: 20, count: 3 },
  { path: "/register", xPct: 55, yPct: 72, count: 4 },
]

function render(heatmap: ProductHeatmapCell[] = cells) {
  return renderToStaticMarkup(<ClickHeatmap heatmap={heatmap} />)
}

describe("ClickHeatmap", () => {
  it("loads the hottest page in a real, scaled-down frame", () => {
    const html = render()

    expect(html).toContain('src="/"')
    expect(html).toContain('title="Live preview of /"')
    expect(html).toContain("pointer-events-none")
    expect(html).toContain("transform:scale(1)")
    expect(html).toContain("1280×800")
  })

  it("ranks the pages by total clicks and keeps the path visible", () => {
    const html = render()

    expect(html.indexOf('title="/"')).toBeLessThan(html.indexOf('title="/register"'))
    expect(html).toContain("12 clicks")
    expect(html).toContain('title="/register"')
  })

  it("offers the desktop and mobile viewports with an opacity slider", () => {
    const html = render()

    expect(html).toContain("Desktop")
    expect(html).toContain("Mobile")
    expect(html).toContain('aria-label="Heatmap opacity"')
    expect(html).toContain("85%")
  })

  it("plots every click of the selected page with its coordinates and share", () => {
    const html = render()

    expect(html).toContain('data-zone="/-40-60"')
    expect(html).toContain('data-zone="/-10-20"')
    expect(html).toContain("/, X: 40% • Y: 60%, 9 clicks, 75% of page clicks")
    expect(html).toContain("/, X: 10% • Y: 20%, 3 clicks, 25% of page clicks")
    expect(html).not.toContain('data-zone="/register-55-72"')
  })

  it("draws a wireframe instead of a broken frame for a dynamic route", () => {
    const html = render([{ path: "/troubleshooting/:id", xPct: 30, yPct: 40, count: 6 }])

    expect(html).not.toContain("<iframe")
    expect(html).toContain("wireframe")
    expect(html).toContain("/troubleshooting/:id")
    expect(html).toContain("This route has a parameter")
    expect(html).toContain('data-zone="/troubleshooting/:id-30-40"')
  })

  it("never embeds its own workspace route", () => {
    const html = render([{ path: "/business/biz_1/analytics", xPct: 30, yPct: 40, count: 2 }])

    expect(html).not.toContain("<iframe")
    expect(html).toContain("Atai workspace routes are not previewed")
  })
})
