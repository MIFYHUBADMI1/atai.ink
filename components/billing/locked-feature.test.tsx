import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { LockedFeaturePage, LockedSection, featureNameFromTitle } from "./locked-feature"
import { PlanFeatureGate } from "./plan-feature-gate"

/**
 * The concealment gate is a product promise: a founder without the capability
 * must not see the page's design or data. These tests pin the visible contract
 * — a sealed, abstract preview, one honest way forward, and the plan ladder —
 * and that the gated surface's own words never leak through.
 */

describe("featureNameFromTitle", () => {
  it("strips the plan-denial suffix the pages use", () => {
    expect(featureNameFromTitle("Analytics is not included on this plan")).toBe("Analytics")
    expect(featureNameFromTitle("Coding agents are not included on this plan")).toBe("Coding agents")
    expect(featureNameFromTitle("Autonomous agents are not included on your current plan")).toBe(
      "Autonomous agents",
    )
    expect(featureNameFromTitle("Knowledge base is part of Scale")).toBe("Knowledge base")
    expect(featureNameFromTitle("Competition intelligence is not included on this plan")).toBe(
      "Competition intelligence",
    )
    expect(featureNameFromTitle("Your plan does not include AI Marketing Studio.")).toBe(
      "Marketing Studio",
    )
  })
})

describe("LockedFeaturePage", () => {
  it("conceals the surface behind a sealed, abstract preview", () => {
    const html = renderToStaticMarkup(
      <LockedFeaturePage feature="Autonomous agents" requiredPlan="Scale" />,
    )

    expect(html).toContain("Autonomous agents")
    expect(html).toContain("Scale")
    expect(html).toContain("Sealed")
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain("Preview unlocks with your plan")
    // The real workspace's own copy must never appear on the cover.
    expect(html).not.toContain("How agents work")
    expect(html).not.toContain("Run now")
  })

  it("renders a real product mark in the sealed preview when given one", () => {
    const html = renderToStaticMarkup(
      <LockedFeaturePage
        feature="Autonomous agents"
        requiredPlan="Scale"
        iconSrc="https://cdn.example.com/bot.png"
      />,
    )

    expect(html).toContain('src="https://cdn.example.com/bot.png"')
    expect(html).toContain("size-full object-contain")
    expect(html).not.toContain("bg-white")
  })

  it("offers one honest way forward and the plan ladder", () => {
    const html = renderToStaticMarkup(
      <LockedFeaturePage feature="Autonomous agents" requiredPlan="Scale" />,
    )

    expect(html).toContain("Unlock with Scale")
    expect(html).toContain("Compare plans")
    expect(html).toContain("Where it unlocks")
    expect(html).toContain("Explorer")
    expect(html).toContain("Enterprise")
  })

  it("states what is kept without shipping the rows", () => {
    const html = renderToStaticMarkup(
      <LockedFeaturePage
        feature="Autonomous agents"
        requiredPlan="Scale"
        note="You already have 2 agents on this account."
      />,
    )

    expect(html).toContain("You already have 2 agents on this account.")
  })

  it("is mobile-first: full-width actions and wrapping text", () => {
    const html = renderToStaticMarkup(
      <LockedFeaturePage feature="Autonomous agents" requiredPlan="Scale" />,
    )

    expect(html).toContain("w-full justify-center sm:w-auto")
    expect(html).toContain("break-words")
    expect(html).toContain("text-balance")
  })
})

describe("PlanFeatureGate", () => {
  it("maps a known capability to its selling copy, keeping the reason small", () => {
    const html = renderToStaticMarkup(
      <PlanFeatureGate
        title="Analytics is not included on this plan"
        description="Analytics is not available on this plan."
        requiredPlan="Premium Starter"
      />,
    )

    expect(html).toContain("See what visitors actually do")
    expect(html).toContain("Premium Starter")
    expect(html).toContain("Analytics is not available on this plan.")
  })

  it("keeps an unmapped page's own words", () => {
    const html = renderToStaticMarkup(
      <PlanFeatureGate
        title="Something bespoke is not included on this plan"
        description="A bespoke reason."
        requiredPlan="Growth"
      />,
    )

    expect(html).toContain("Something bespoke is not included on this plan")
    expect(html).toContain("A bespoke reason.")
  })
})

describe("LockedSection", () => {
  it("renders a compact cover with one call to action", () => {
    const html = renderToStaticMarkup(<LockedSection feature="Knowledge base" requiredPlan="Scale" />)

    expect(html).toContain("Knowledge base")
    expect(html).toContain("Unlock with Scale")
  })
})
