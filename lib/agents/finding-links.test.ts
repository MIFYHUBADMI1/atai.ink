import { describe, expect, it } from "vitest"

import { findingCofounderHref, findingCofounderPrompt } from "./finding-links"

const finding = {
  projectId: "project_1",
  businessId: null,
  title: "Checkout page loses 60% of visitors",
  detail: "Most sessions end on the checkout step.",
  sourceAgentKind: "optimize",
  evidence: [{ source: "analytics", label: "exit rate", value: "61%" }],
}

describe("finding continuation links", () => {
  it("opens the project-scoped co-founder with the finding and its evidence", () => {
    const href = findingCofounderHref(finding)
    expect(href.startsWith("/cofounder?scope=project&scopeId=project_1&prompt=")).toBe(true)
    const prompt = decodeURIComponent(href.split("prompt=")[1] ?? "")
    expect(prompt).toContain("Checkout page loses 60% of visitors")
    expect(prompt).toContain("exit rate: 61%")
    expect(prompt).toContain("how will we know it worked")
  })

  it("prefers the business scope when the finding belongs to one", () => {
    const href = findingCofounderHref(finding, { businessId: "business_9" })
    expect(href.startsWith("/cofounder?scope=business&scopeId=business_9&prompt=")).toBe(true)
  })

  it("bounds the prompt so a long finding cannot produce a giant URL", () => {
    const prompt = findingCofounderPrompt({ ...finding, detail: "x".repeat(5_000) })
    expect(prompt.length).toBeLessThanOrEqual(700)
  })
})
