import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import AnalyticsLoading from "./loading"

describe("AnalyticsLoading", () => {
  it("shows a dashboard-shaped skeleton while the first read loads", () => {
    const html = renderToStaticMarkup(<AnalyticsLoading />)

    expect(html).toContain('aria-busy="true"')
    expect(html).toContain("Loading analytics dashboard")
    expect((html.match(/data-slot="skeleton"/g) ?? []).length).toBeGreaterThan(10)
  })
})
