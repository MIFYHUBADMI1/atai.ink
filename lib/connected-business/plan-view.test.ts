import { describe, expect, it } from "vitest"

import { destinationForTool, HORIZON_LABEL, planPromptFor, type PlanPriority } from "./plan-view"

const priority: PlanPriority = {
  title: "Rewrite the hero",
  explanation: "The hero states what you sell but not who it is for.",
  whyItMatters: "A visitor cannot tell in one line whether this is for them.",
  expectedOutcome: "More visitors start the signup flow.",
  priority: "immediate",
  ataiSection: "Growth",
  href: "/business/biz_1/plan",
  executableNow: true,
}

describe("planPromptFor", () => {
  it("turns a starting point into a focused, human planning request", () => {
    const prompt = planPromptFor(priority)

    expect(prompt).toContain('Help me plan this next step: "Rewrite the hero".')
    expect(prompt).toContain("Why it matters: A visitor cannot tell")
    expect(prompt).toContain("What I want to happen: More visitors start the signup flow.")
    expect(prompt).toContain("first three actions")
    expect(prompt).not.toContain("Scope:")
    expect(prompt).not.toContain("<evidence>")
  })

  it("falls back to the explanation when there is no separate why", () => {
    expect(planPromptFor({ ...priority, whyItMatters: "" })).toContain(
      "Why it matters: The hero states what you sell",
    )
  })
})

describe("HORIZON_LABEL", () => {
  it("names the three horizons in the founder's words", () => {
    expect(HORIZON_LABEL).toEqual({ immediate: "Now", short_term: "Soon", later: "Later" })
  })
})

describe("destinationForTool", () => {
  it("sends an SEO audit to the page that renders it", () => {
    expect(destinationForTool("run_business_seo_audit", "biz_1")).toEqual({
      href: "/business/biz_1/seo-conversion-audit",
      label: "SEO & conversion",
    })
  })

  it("sends marketing drafts to the Studio", () => {
    expect(destinationForTool("generate_marketing_copy", "biz_1").href).toBe(
      "/business/biz_1/growth/studio",
    )
    expect(destinationForTool("refine_marketing_content", "biz_1").href).toBe(
      "/business/biz_1/growth/studio",
    )
  })

  it("keeps the plan thread for anything whose result lands in it", () => {
    expect(destinationForTool("propose_campaign", "biz_1")).toEqual({
      href: "/business/biz_1/plan",
      label: "this plan",
    })
  })
})
