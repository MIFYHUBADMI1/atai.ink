import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { VisitorCountriesList } from "./visitor-countries-list"
import { buildVisitorCountryRows } from "./visitor-geo"
import { VisitorWorldMap } from "./visitor-world-map"

const rows = buildVisitorCountryRows(
  [
    { name: "US", sessions: 12, visitors: 10 },
    { name: "GB", sessions: 8, visitors: 6 },
    { name: "DE", sessions: 5, visitors: 4 },
  ],
  20,
)

describe("VisitorWorldMap", () => {
  it("renders an interactive, zoomable world map", () => {
    const html = renderToStaticMarkup(<VisitorWorldMap rows={rows} />)

    expect(html).toContain('aria-label="World map of visitors by country"')
    expect(html).toContain("Zoom in")
    expect(html).toContain("Zoom out")
    expect(html).toContain("Reset map")
    expect(html).toContain("More visitors")
  })
})

describe("VisitorCountriesList", () => {
  it("ranks countries with visitor counts and shares", () => {
    const html = renderToStaticMarkup(<VisitorCountriesList rows={rows} />)

    expect(html).toContain("Top countries")
    expect(html).toContain("United States")
    expect(html).toContain("United Kingdom")
    expect(html).toContain("Germany")
    expect(html).toContain("10")
    expect(html).toContain("50%")
  })
})
