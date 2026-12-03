import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { OnboardingHero } from "./onboarding-hero"

/**
 * The hero is the only place the roadmap progress is shown, so the count, the
 * percentage and the bar must all come from the same two numbers.
 */
describe("OnboardingHero", () => {
  it("shows the count and percentage once, and drives the bar from them", () => {
    const html = renderToStaticMarkup(<OnboardingHero completed={4} total={9} />)

    expect(html).toContain("Getting started")
    expect(html).toContain("Onboard your application or business")
    expect(html).toContain("Your progress")
    expect(html).toContain("44%")
    expect(html).toContain("4 of 9 steps complete")
    expect(html).toContain('aria-valuenow="44"')
    expect(html).toContain('role="progressbar"')
    expect(html).toContain("width:44%")
  })

  it("renders an empty bar instead of dividing by zero", () => {
    const html = renderToStaticMarkup(<OnboardingHero completed={0} total={0} />)

    expect(html).toContain("0%")
    expect(html).toContain("0 of 0 steps complete")
    expect(html).toContain('aria-valuenow="0"')
  })
})
