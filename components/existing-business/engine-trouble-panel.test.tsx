import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { EngineTroublePanel } from "./engine-trouble-panel"

vi.mock("@/lib/client/api", () => ({
  jsonFetcher: vi.fn(),
  patchJson: vi.fn(),
}))

describe("EngineTroublePanel", () => {
  it("asks for a planning engine switch instead of retrying the same model", () => {
    const html = renderToStaticMarkup(
      createElement(EngineTroublePanel, {
        projectId: "p1",
        scope: "planning",
        failedEngine: {
          tierId: "spark",
          tierName: "Spark",
          modelId: "vendor/spark",
          creditsPerMessage: 0,
        },
        reason: "format",
        basePlanCost: 500,
        initialPicking: true,
        onRetry: () => undefined,
        retrying: false,
      }),
    )

    expect(html).toContain("couldn’t write the plan")
    expect(html).toContain("Pick the engine for planning")
    expect(html).toContain("Retry the plan")
    expect(html).toContain("base plan price")
    expect(html).not.toContain("You only pay for the write")
  })

  it("keeps the business-read copy for a read failure", () => {
    const html = renderToStaticMarkup(
      createElement(EngineTroublePanel, {
        projectId: "p1",
        failedEngine: {
          tierId: "spark",
          tierName: "Spark",
          modelId: "vendor/spark",
          creditsPerMessage: 0,
        },
        reason: "format",
        onRetry: () => undefined,
        retrying: false,
      }),
    )

    expect(html).toContain("You only pay for the write")
    expect(html).toContain("Try again")
    expect(html).not.toContain("Retry the plan")
  })
})
