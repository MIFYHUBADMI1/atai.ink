import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { CapabilityEditor } from "./capability-editor"
import { emptyCapabilitySelections } from "@/lib/billing/capabilities/compile"

describe("CapabilityEditor", () => {
  it("renders the full capability model grouped by journey", () => {
    const html = renderToStaticMarkup(
      <CapabilityEditor
        planId="prod_subscription_growth"
        value={emptyCapabilitySelections()}
        onChange={() => undefined}
      />,
    )
    expect(html).toContain("Capabilities and benefits")
    expect(html).toContain("Baseline")
    expect(html).toContain("Build")
    expect(html).toContain("Runtime &amp; SDK")
    expect(html).toContain("Grow")
    expect(html).toContain("Production build")
    expect(html).toContain("Runtime API")
    expect(html).toContain("Always included")
    expect(html).toContain("This plan grants")
  })

  it("shows the selected benefits in the summary", () => {
    const value = emptyCapabilitySelections().map((selection) => {
      if (selection.key === "projects.max") return { ...selection, value: 4 }
      if (selection.key === "build.production") return { ...selection, value: true }
      if (selection.key === "runtime.api") return { ...selection, value: true }
      if (selection.key === "credits.monthly") return { ...selection, value: 360_000 }
      return selection
    })
    const html = renderToStaticMarkup(
      <CapabilityEditor planId="prod_subscription_growth" value={value} onChange={() => undefined} />,
    )
    expect(html).toContain("4 projects")
    expect(html).toContain("Production build")
    expect(html).toContain("Runtime API")
    expect(html).toContain("360,000 monthly credits")
  })

  it("does not mark Marketing Studio as needing wiring", () => {
    const value = emptyCapabilitySelections().map((selection) =>
      selection.key === "growth.content" ? { ...selection, value: true } : selection,
    )
    const html = renderToStaticMarkup(
      <CapabilityEditor planId="prod_subscription_growth" value={value} onChange={() => undefined} />,
    )
    expect(html).toContain("Marketing Studio")
    expect(html).not.toContain("no server enforcement yet")
  })

  it("does not mark multi-business analytics as needing wiring", () => {
    const value = emptyCapabilitySelections().map((selection) =>
      selection.key === "analytics.multi_business" ? { ...selection, value: true } : selection,
    )
    const html = renderToStaticMarkup(
      <CapabilityEditor planId="prod_subscription_scale" value={value} onChange={() => undefined} />,
    )
    expect(html).toContain("Multi-business analytics")
    expect(html).not.toContain("no server enforcement yet")
  })

  it("does not mark customer insights as needing wiring", () => {
    const value = emptyCapabilitySelections().map((selection) =>
      selection.key === "analytics.customer_insights" ? { ...selection, value: true } : selection,
    )
    const html = renderToStaticMarkup(
      <CapabilityEditor planId="prod_subscription_scale" value={value} onChange={() => undefined} />,
    )
    expect(html).toContain("Customer insights")
    expect(html).not.toContain("no server enforcement yet")
  })

  it("does not mark priority compute as needing wiring", () => {
    const value = emptyCapabilitySelections().map((selection) =>
      selection.key === "hosting.compute_priority" ? { ...selection, value: true } : selection,
    )
    const html = renderToStaticMarkup(
      <CapabilityEditor planId="prod_subscription_growth" value={value} onChange={() => undefined} />,
    )
    expect(html).toContain('<span class="text-sm font-medium">Priority compute</span></div>')
    expect(html).toContain("Reserved build capacity")
  })
})
