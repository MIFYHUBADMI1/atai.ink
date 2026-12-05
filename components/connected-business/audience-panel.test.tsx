import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { AudiencePanel, type AudiencePanelProps } from "./audience-panel"

const props: AudiencePanelProps = {
  countries: [
    { name: "US", sessions: 12, visitors: 10 },
    { name: "GB", sessions: 8, visitors: 6 },
    { name: "DE", sessions: 5, visitors: 4 },
  ],
  visitors: 20,
  windowDays: 30,
  journeys: [
    { steps: ["/", "/pricing", "/checkout"], sessions: 3 },
    { steps: ["/", "/blog"], sessions: 1 },
  ],
  conversions: [{ name: "purchase", count: 2 }],
  customEvents: [{ name: "signup", count: 5 }],
}

function render(overrides: Partial<AudiencePanelProps> = {}) {
  return renderToStaticMarkup(<AudiencePanel {...props} {...overrides} />)
}

describe("AudiencePanel", () => {
  it("shows the globe, the ranked countries and the window", () => {
    const html = render()

    expect(html).toContain("Where they are")
    expect(html).toContain("visitors by country")
    expect(html).toContain("World map of visitors by country")
    expect(html).toContain("Top countries")
    expect(html).toContain("United States")
    expect(html).toContain("United Kingdom")
    expect(html).toContain("20 located visitors")
    expect(html).toContain("3 countries")
    expect(html).toContain("last 30 days")
    expect(html).toContain('aria-label="Map view"')
    expect(html).toContain("Globe")
    expect(html).toContain("Flat map")
    expect(html).toContain('aria-pressed="true"')
  })

  it("draws each repeated path as a journey with its session count", () => {
    const html = render()

    expect(html).toContain("The usual paths")
    expect(html).toContain("2 repeated paths")
    expect(html).toContain("/pricing")
    expect(html).toContain("/checkout")
    expect(html).toContain("3 sessions")
    expect(html).toContain("1 session")
  })

  it("lists conversions and custom events as tiles", () => {
    const html = render()

    expect(html).toContain("Events and conversions")
    expect(html).toContain("7 recorded")
    expect(html).toContain("purchase")
    expect(html).toContain("signup")
  })

  it("explains an empty window instead of rendering nothing", () => {
    const html = render({
      countries: [],
      visitors: 0,
      journeys: [],
      conversions: [],
      customEvents: [],
    })

    expect(html).toContain("No location recorded yet")
    expect(html).toContain("No repeated page sequence yet.")
    expect(html).toContain("No custom events or conversions")
  })
})
