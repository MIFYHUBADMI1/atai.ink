import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  BuilderBreadcrumb,
  BuilderInfoBanner,
  BuilderProCard,
  HowItWorks,
} from "./builder-sections"

describe("builder sections", () => {
  it("renders the four-step explanation with real destinations", () => {
    const html = renderToStaticMarkup(createElement(HowItWorks))

    expect(html).toContain("How It Works")
    expect(html).toContain("Connect Your Business")
    expect(html).toContain("Connect Your Builder")
    expect(html).toContain("Let Atai Plan")
    expect(html).toContain("Dispatch &amp; Track")
  })

  it("keeps the plan card tied to the pricing page", () => {
    const html = renderToStaticMarkup(createElement(BuilderProCard))

    expect(html).toContain("Supercharge Your Development")
    expect(html).toContain('href="/pricing"')
    expect(html).toContain("View plans")
  })

  it("keeps the information banner tied to the docs", () => {
    const html = renderToStaticMarkup(createElement(BuilderInfoBanner))

    expect(html).toContain("Your AI co-founder works with your connected tools")
    expect(html).toContain('href="/docs"')
  })

  it("uses the current business in the breadcrumb", () => {
    const html = renderToStaticMarkup(
      createElement(BuilderBreadcrumb, { businessId: "biz_1", businessName: "Mira Cakes" }),
    )

    expect(html).toContain("Mira Cakes")
    expect(html).toContain('href="/business/biz_1"')
    expect(html).toContain("Connect Your Coding Agent")
  })
})
