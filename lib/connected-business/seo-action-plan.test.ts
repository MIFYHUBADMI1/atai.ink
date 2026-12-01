import { describe, expect, it } from "vitest"

import type { SeoAnalysisReport } from "@/lib/types/db"
import {
  buildSeoActionPlan,
  fixPromptForIssue,
  fixPromptForPlanStep,
  seoPlanStorageKey,
} from "./seo-action-plan"

const analysis: SeoAnalysisReport = {
  headline: "The site is not SEO-ready yet",
  verdict: "The crawl found gaps.",
  scoreExplanation: "A bounded crawl cannot verify everything.",
  mostCriticalFinding: {
    title: "No page title",
    whyItMatters: "Search results have nothing to show.",
    evidence: "The title was empty.",
    action: "Write a unique title.",
    findingIds: ["title"],
  },
  issues: [
    {
      title: "Missing page title",
      severity: "high",
      evidence: "The title was empty.",
      whyItMatters: "Search results have nothing to show.",
      action: "Write a unique title.",
      findingIds: ["title"],
    },
  ],
  risks: ["The site stays hard to find."],
  whereToWork: [
    {
      area: "Page metadata",
      why: "Metadata is the first signal.",
      action: "Write a unique title and description.",
      findingIds: ["title"],
    },
  ],
  nextSteps: [
    "Write a unique title and description.",
    "Re-run the crawl.",
  ],
}

describe("buildSeoActionPlan", () => {
  it("orders focus areas first and folds duplicate next steps into them", () => {
    const plan = buildSeoActionPlan(analysis)
    expect(plan[0]).toMatchObject({ source: "focus", title: "Page metadata" })
    expect(plan.map((step) => step.action)).toContain("Re-run the crawl.")
    expect(plan.filter((step) => /unique title and description/i.test(step.action))).toHaveLength(1)
  })

  it("falls back to issues when the model gives no plan text", () => {
    const plan = buildSeoActionPlan({ ...analysis, whereToWork: [], nextSteps: [] })
    expect(plan).toHaveLength(1)
    expect(plan[0].source).toBe("issue")
    expect(plan[0].title).toBe("Missing page title")
  })

  it("keeps the plan short enough to work through", () => {
    const plan = buildSeoActionPlan({
      ...analysis,
      whereToWork: Array.from({ length: 12 }, (_, index) => ({
        area: `Area ${index}`,
        why: "Why",
        action: `Action ${index}`,
        findingIds: ["title"],
      })),
    })
    expect(plan.length).toBeLessThanOrEqual(8)
  })
})

describe("fix prompts", () => {
  it("turns one issue into a copy-ready prompt with guardrails", () => {
    const prompt = fixPromptForIssue(analysis.issues[0], analysis)
    expect(prompt).toContain("Missing page title")
    expect(prompt).toContain("Write a unique title.")
    expect(prompt).toContain("Do not claim rankings")
    expect(prompt).toContain("Tell me which files changed")
  })

  it("turns one plan step into a copy-ready prompt", () => {
    const [step] = buildSeoActionPlan(analysis)
    const prompt = fixPromptForPlanStep(step, analysis)
    expect(prompt).toContain("Page metadata")
    expect(prompt).toContain("Write a unique title and description.")
  })
})

describe("seoPlanStorageKey", () => {
  it("is stable for the same plan and separate for another business", () => {
    const plan = buildSeoActionPlan(analysis)
    expect(seoPlanStorageKey("biz_1", plan)).toBe(seoPlanStorageKey("biz_1", plan))
    expect(seoPlanStorageKey("biz_1", plan)).not.toBe(seoPlanStorageKey("biz_2", plan))
  })
})
