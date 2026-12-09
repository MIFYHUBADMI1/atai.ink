import { describe, expect, it } from "vitest"

import type { MirrorProject } from "@/lib/types/project"
import { assessmentText } from "./sources"

const project = {
  id: "project-1",
  userId: "owner-1",
  name: "Shop",
  mode: "scratch",
  state: "ready",
  createdAt: 1,
  updatedAt: 1,
  events: [],
  conversation: [],
  deployment: {},
  deploymentHistory: [],
  intake: {
    collectedAt: 1,
    objectives: [],
    displayName: "Northwind Shop",
    assessment: {
      status: "completed",
      generatedAt: Date.UTC(2026, 0, 2),
      result: {
        generatedAt: Date.UTC(2026, 0, 2),
        evidence: { websiteAnalysed: true, pagesCrawled: 4, ownerDescription: true, domainVerified: false },
        understanding: "Northwind sells durable kitchen tools to home cooks.",
        currentPosition: "Traffic is growing but checkout leaks.",
        strengths: [{ title: "Clear niche", detail: "Every page names the customer.", basis: "observed", evidence: "homepage" }],
        challenges: [{ title: "Weak checkout", detail: "Two pages lose buyers.", basis: "observed" }],
        growthOpportunities: [{ title: "Email capture", detail: "No welcome offer.", basis: "inferred" }],
        technicalOpportunities: [],
        marketingOpportunities: [],
        priorities: [
          {
            title: "Fix checkout",
            explanation: "Reduce the steps between cart and payment.",
            whyItMatters: "Every lost step is lost revenue.",
            expectedOutcome: "More completed orders.",
            priority: "immediate",
            ataiSection: "Growth",
            route: "/business/biz-1/growth",
            executableNow: true,
          },
        ],
        actionPlan: [{ horizon: "immediate", items: ["Audit the cart page", "Add a guest checkout"] }],
        openQuestions: ["Which payment provider is live?"],
      },
    },
  },
} as unknown as MirrorProject

describe("knowledge sources", () => {
  it("turns the stored assessment into a citable document", () => {
    const text = assessmentText(project)
    expect(text).toContain("Northwind Shop")
    expect(text).toContain("Understanding:")
    expect(text).toContain("Fix checkout")
    expect(text).toContain("Every lost step is lost revenue.")
    expect(text).toContain("Audit the cart page")
    expect(text).toContain("Which payment provider is live?")
  })

  it("returns nothing when no assessment has been generated", () => {
    expect(assessmentText({ ...project, intake: undefined } as MirrorProject)).toBeNull()
  })
})
