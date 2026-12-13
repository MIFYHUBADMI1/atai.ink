import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { LandingAnalytics } from "./sections"

describe("LandingAnalytics", () => {
  it("shows the four analytics views with explanations and the first-user credit", () => {
    const html = renderToStaticMarkup(createElement(LandingAnalytics))

    expect(html).toContain("Know what visitors do after they arrive.")
    expect(html).toContain("At a glance: the business in one screen")
    expect(html).toContain("Traffic over time, and where it comes from")
    expect(html).toContain("Audience and paths: who arrives, and where they go next")
    expect(html).toContain("Engagement detail: how far people read and where they stop")
    expect(html).toContain("Thank you to one of our first users.")
    expect(html).toContain("illustrative")

    for (const image of [
      "analytics-at-a-glance.webp",
      "analytics-traffic.webp",
      "analytics-audience-paths.webp",
      "analytics-engagement.webp",
    ]) {
      expect(html).toContain(image)
    }
  })
})
