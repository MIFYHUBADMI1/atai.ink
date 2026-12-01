import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductHeatmapCell } from "@/lib/analytics/product/summary"

import { ClickHeatmap } from "./click-heatmap"

const cells: ProductHeatmapCell[] = [
  { path: "/", xPct: 40, yPct: 60, count: 9 },
  { path: "/", xPct: 10, yPct: 20, count: 3 },
  { path: "/register", xPct: 55, yPct: 72, count: 4 },
]

function render(heatmap: ProductHeatmapCell[] = cells, siteUrl?: string | null) {
  return renderToStaticMarkup(<ClickHeatmap heatmap={heatmap} siteUrl={siteUrl} />)
}

describe("ClickHeatmap", () => {
  it("starts on the live page, flagged so the visit is not counted", () => {
    const html = render(cells, "https://shop.example.com")

    expect(html).toContain("<iframe")
    expect(html).toContain("shop.example.com/?atai_preview=1")
    expect(html).not.toContain('src="/"')
    expect(html).toContain("Some sites refuse to be embedded")
    expect(html).toContain("1280×800")
  })

  it("never captures a screenshot unless the founder asks for one", () => {
    const html = renderToStaticMarkup(
      <ClickHeatmap heatmap={cells} siteUrl="https://shop.example.com" screenshotHref="/api/businesses/biz_1/site-preview" />,
    )

    expect(html).toContain("Screenshot")
    expect(html).not.toContain("Capturing the page")
    expect(html).not.toContain("site-preview?")
  })

  it("ranks the pages by total clicks and keeps the path visible", () => {
    const html = render(cells, "https://shop.example.com")

    expect(html.indexOf('title="/"')).toBeLessThan(html.indexOf('title="/register"'))
    expect(html).toContain("12 clicks")
    expect(html).toContain('title="/register"')
  })

  it("offers the desktop and mobile viewports with an opacity slider", () => {
    const html = render(cells, "https://shop.example.com")

    expect(html).toContain("Desktop")
    expect(html).toContain("Mobile")
    expect(html).toContain('aria-label="Heatmap opacity"')
    expect(html).toContain("85%")
  })

  it("plots every click of the selected page with its coordinates and share", () => {
    const html = render(cells, "https://shop.example.com")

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

  it("previews the founder's own site, not this workspace's page", () => {
    const html = render(cells, "https://shop.example.com")

    expect(html).toContain("<iframe")
    expect(html).toContain("shop.example.com/")
    expect(html).not.toContain('src="/"')
  })

  it("treats a workspace-looking path as the founder's own page on their site", () => {
    const html = render([{ path: "/business/cakes", xPct: 20, yPct: 30, count: 3 }], "https://shop.example.com")

    expect(html).toContain("shop.example.com/business/cakes")
    expect(html).not.toContain('src="/business/cakes"')
  })

  it("offers the screenshot switch beside the live page", () => {
    const html = renderToStaticMarkup(
      <ClickHeatmap heatmap={cells} siteUrl="https://shop.example.com" screenshotHref="/api/businesses/biz_1/site-preview" />,
    )

    expect(html).toContain("Screenshot")
    expect(html).toContain("Live page")
  })

  it("draws a wireframe when the site address is unknown, instead of this workspace's page", () => {
    const html = render([{ path: "/login", xPct: 30, yPct: 40, count: 2 }])

    expect(html).not.toContain("<iframe")
    expect(html).not.toContain('src="/login"')
    expect(html).toContain("Prove your domain")
  })
})
